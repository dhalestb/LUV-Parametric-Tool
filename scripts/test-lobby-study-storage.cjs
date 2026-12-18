// Run the actual route and versioned native workers against disposable storage.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const {randomUUID, createHash} = require('node:crypto');
const {NextRequest} = require('next/server');
require('./ts-test-register.cjs');

test('Lobby generation, durable reads, regeneration and failures', async t => {
  const root = path.resolve(__dirname, '..');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'luv-storage-test-'));
  const files = path.join(scratch, 'data/lobby-generated/v1');
  const historical = '414c91ae-a8ea-4ab1-a7d0-75f3664a6bf8';
  const cwd = process.cwd();
  const env = {...process.env};
  t.after(() => {
    process.chdir(cwd);
    process.env = env;
    if (path.dirname(scratch) === os.tmpdir() && path.basename(scratch).startsWith('luv-storage-test-')) {
      fs.rmSync(scratch, {recursive: true, force: true});
    }
  });
  fs.mkdirSync(files, {recursive: true});
  fs.copyFileSync(path.join(root, 'data/lobby-generated/v1', historical + '.json'), path.join(files, historical + '.json'));
  process.chdir(scratch);
  for (const key of ['VERCEL','VERCEL_ENV','BLOB_READ_WRITE_TOKEN','BLOB_STORE_ID','LUV_SITE_REQUIRE_ACCESS']) delete process.env[key];

  const blobs = new Map();
  let fault;
  const blobSDK = {
    async put(name, raw, options) {
      assert.match(name, /^lobby-generated\/v1\/(preview\/shared|production\/visitors\/[a-f0-9]{64})\//);
      assert.equal(options.access, 'private');
      assert.equal(options.addRandomSuffix, false);
      assert.equal(options.allowOverwrite, false);
      if (fault === 'save' || blobs.has(name)) throw Error('Private write failed');
      blobs.set(name, raw);
    },
    async get(name, options) {
      assert.deepEqual(options, {access: 'private', useCache: false});
      if (fault === 'read') throw Error('Private read failed');
      return blobs.has(name) ? {statusCode: 200, stream: new Response(blobs.get(name)).body} : null;
    },
    async list({prefix, cursor}) {
      if (fault === 'list') throw Error('Private listing failed');
      const names = [...blobs.keys()].filter(k => k.startsWith(prefix));
      const index = Number(cursor || 0);
      return {blobs: names.slice(index, index + 1).map(pathname => ({pathname})),
        hasMore: index + 1 < names.length, cursor: String(index + 1)};
    },
  };
  const load = Module._load;
  t.mock.method(Module, '_load', function(name, ...args) {
    if (name === '@vercel/blob') return blobSDK;
    return load.call(this, name.startsWith('@/') ? path.join(root, 'src', name.slice(2)) : name, ...args);
  });
  const storage = require('../src/server/lobbyStudyStorage.ts');
  process.chdir(root);
  const routePath = require.resolve('../src/app/api/lobby-generate/route.ts');
  let route = require(routePath);
  let origin = 'http://localhost:3000';
  let cookie;
  let admin=true;
  process.env.LUV_SITE_ORIGIN=origin;process.env.LUV_SITE_REQUIRE_ACCESS='1';process.env.LUV_SITE_ACCESS_KEY='lobby-test-access-only-'.repeat(2);
  function request(query, body, headers={}) {
    return new NextRequest(origin + '/api/lobby-generate' + query, {
      method: body ? 'POST' : 'GET', headers: {host: new URL(origin).host, origin, ...(admin ? {'x-luv-site-key':process.env.LUV_SITE_ACCESS_KEY} : {}), ...(cookie ? {cookie} : {}), ...headers}, body: body && JSON.stringify(body),
    });
  }
  const get = (id) => route.GET(request(id ? '?id=' + id : ''));
  const post = body => route.POST(request('', body));
  async function expectStatus(response, status) {
    const json = await response.json();
    assert.equal(response.status, status, json.error);
    return json;
  }

  const bytes = fs.readFileSync(path.join(files, historical + '.json'), 'utf8');
  const fixture = JSON.parse(bytes);
  const input = {...fixture.request, operation: 'new'};
  delete input.parentStudyId;
  const localId = randomUUID();
  const local = JSON.stringify({...fixture, id: localId});
  const shared = {kind:'shared'};
  const writes = await Promise.allSettled([storage.saveLobbyStudy(shared, localId, local), storage.saveLobbyStudy(shared, localId, local)]);
  assert.equal(writes.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(await (await get(localId)).text(), local);
  assert.equal((await expectStatus(await get(), 200)).studies.length, 2);
  // This v1 compressed study predates the explicit engineRevision field.
  const legacyId = '3b3a0768-fbfd-4edf-a176-1d376fee84a1';
  const legacyBytes = fs.readFileSync(path.join(root, 'data/lobby-generated/v1', legacyId + '.json'), 'utf8');
  fs.writeFileSync(path.join(files, legacyId + '.json'), legacyBytes);
  const legacy = JSON.parse(legacyBytes);
  assert.equal(legacy.request.engineRevision, undefined);
  const localChild = await expectStatus(await post({...legacy.request, operation:'regenerate', parentStudyId:legacyId}), 201);
  assert.equal(localChild.provenance.engineRevision, 'bf7fc3c');
  assert.deepEqual(localChild.architecture, legacy.architecture);
  assert.equal(await (await get(legacyId)).text(), legacyBytes);
  assert.deepEqual(await (await get(localChild.id)).json(), localChild);

  Object.assign(process.env, {VERCEL:'1', VERCEL_ENV:'preview', VERCEL_URL:'fixture.vercel.app'});
  origin = 'https://fixture.vercel.app';
  let protectedHost = false;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'manual');
    return protectedHost ? Response.json({protection:{vercel_auth_enabled:true}}, {status:401}) : new Response(null, {status:403});
  });
  admin=false;
  await expectStatus(await get(historical),404);
  await expectStatus(await post(input),428);
  assert.deepEqual((await expectStatus(await get(),200)).studies,[]);
  admin=true;process.env.LUV_SITE_ORIGIN=origin;
  protectedHost = true;
  assert.equal((await expectStatus(await post(input), 503)).geometryRejected, false);
  process.env.BLOB_READ_WRITE_TOKEN = 'mock-sdk-only';
  const parentResponse = await post(input);
  assert.equal(parentResponse.headers.get('cache-control'), 'private, no-store');
  const parent = await expectStatus(parentResponse, 201);
  assert(parent.validation.passed);
  assert.deepEqual(parent.request.source, input.source);
  const regenerate = {...parent.request, operation:'regenerate', parentStudyId:parent.id};

  delete require.cache[routePath];
  route = require(routePath);
  const parentBytes = await (await get(parent.id)).text();
  assert.deepEqual(JSON.parse(parentBytes), parent);
  const child = await expectStatus(await post(regenerate), 201);
  assert.notEqual(child.id, parent.id);
  assert.equal(child.provenance.parentStudyId, parent.id);
  for (const key of ['engineRevision','engineSHA256','sourceCommit','packageManifestSHA256']) {
    assert.equal(child.provenance[key], parent.provenance[key]);
  }
  for (const key of ['architecture','letters','components']) assert.deepEqual(child[key], parent[key]);
  assert.deepEqual(child.request.source, parent.request.source);
  const historicalChild = await expectStatus(await post({...input, operation:'regenerate', parentStudyId:historical}), 201);
  assert.deepEqual(historicalChild.architecture, fixture.architecture);
  assert.equal(historicalChild.provenance.parentStudyId, historical);
  await assert.rejects(storage.saveLobbyStudy(shared, parent.id, '{}'), storage.LobbyStorageError);
  await assert.rejects(storage.saveLobbyStudy(shared, historical, '{}'), storage.LobbyStorageError);
  assert.equal(await (await get(parent.id)).text(), parentBytes);
  assert.equal(await (await get(historical)).text(), bytes);
  const {studies} = await expectStatus(await get(), 200);
  assert.deepEqual(new Set(studies.map(s => s.id)), new Set([parent.id,child.id,historicalChild.id,historical,localId,legacyId,localChild.id]));
  assert.deepEqual(studies.map(s => s.created), studies.map(s => s.created).sort().reverse());
  await expectStatus(await get(randomUUID()), 404);
  await expectStatus(await post({...regenerate, parentStudyId:randomUUID()}), 404);
  for (const [mode, action] of [['save', () => post(input)], ['list', () => get()], ['read', () => get(parent.id)], ['read', () => post(regenerate)]]) {
    fault = mode;
    const failure = await expectStatus(await action(), 503);
    assert.equal(failure.code, 'LOBBY_STORAGE_ERROR');
    assert.equal(failure.geometryRejected, false);
  }
  fault = null;
  const outsideField = input.source.map((letter, i) => i ? letter : {...letter, x: 1000});
  const rejected = await expectStatus(await post({...input, source:outsideField}), 422);
  assert.equal(rejected.geometryRejected, true);
  assert.equal(blobs.size, 3);
  assert.equal(fs.readdirSync(files).length, 4);
  process.env.VERCEL_ENV = 'production';admin=false;
  protectedHost = false;
  async function startVisitor() {
    const session = await route.GET(request('', undefined, {'x-luv-lobby-session':'initialize'}));
    assert.equal(session.status, 204);
    const set = session.headers.get('set-cookie');
    for (const flag of ['__Host-', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert(set.includes(flag));
    return set.split(';')[0];
  }
  await expectStatus(await post(input), 428);
  assert.equal((await expectStatus(await get(), 200)).studies.length, 0);
  const first = await startVisitor();
  cookie = first;
  await expectStatus(await route.POST(request('', input, {origin:'https://another.example'})), 403);
  const privateStudy = await expectStatus(await post(input), 201);
  const privateRegen = {...privateStudy.request, operation:'regenerate', parentStudyId:privateStudy.id};
  cookie = undefined;
  cookie = await startVisitor();
  assert.notEqual(cookie, first);
  for (const id of [privateStudy.id, historical, parent.id]) await expectStatus(await get(id), 404);
  await expectStatus(await post(privateRegen), 404);
  assert.equal((await expectStatus(await get(), 200)).studies.length, 0);
  cookie = first;
  assert.deepEqual(await expectStatus(await get(privateStudy.id), 200), privateStudy);
  const privateChild = await expectStatus(await post(privateRegen), 201);
  assert.deepEqual(privateChild.architecture, privateStudy.architecture);
  assert.equal(privateChild.provenance.parentStudyId, privateStudy.id);
  assert.equal((await expectStatus(await get(), 200)).studies.length, 2);
  process.env.VERCEL_ENV = 'preview';
  assert.deepEqual((await expectStatus(await get(), 200)).studies,[]);
  protectedHost = true;
  assert.equal((await expectStatus(await get(), 200)).studies.length, 0);
  console.log('Native generation and regeneration matched. Engine', parent.provenance.engineRevision,
    'mesh SHA-256', createHash('sha256').update(JSON.stringify(parent.architecture)).digest('hex'));
});
