// Read only. Optionally compare a new test-miami-tier-composition run to this checkpoint.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join, resolve} = require('node:path');
const {gunzipSync} = require('node:zlib');

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const hash = value => digest(JSON.stringify(value));
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const fresh = process.argv[2] && resolve(process.argv[2]);
const preview = json(join(__dirname, 'views', 'measures.json'));
const archives = {
  '5012c4a1': 'c750e978d6b89b7a20ff561787cd1d538d27e045008db79e457c9de18267436c',
  '9071c4ff': '51cab52895c1395f921865b9f2880c827bbac843725dc80972265a7b5f4fab1c',
};

function checkGeometry(record, label) {
  const {orientation, design: {architecture}} = record;
  assert.equal(hash(orientation.components), orientation.geometryHash, label + ' source letters');
  assert.equal(hash(architecture.architecture), architecture.geometryHash, label + ' mesh');
  assert.equal(architecture.parentOrientationId, orientation.id, label + ' parent ID');
  assert.equal(architecture.parentGeometryHash, orientation.geometryHash, label + ' parent hash');
  return architecture;
}

const zones = new Map();
for (const [prefix, expected] of Object.entries(archives)) {
  const file = join(__dirname, '../../public/approved-miami-clusters', prefix + '.json.gz');
  const bytes = gunzipSync(readFileSync(file));
  assert.equal(digest(bytes), expected, prefix + ' approved archive');
  const record = JSON.parse(bytes);
  checkGeometry(record, prefix);
  const zone = record.reference.site.zones.find(z => z.id === record.reference.zoneId);
  zones.set(zone.name.split(' ')[0], zone);
  console.log('Verified approved cluster', prefix, zone.name);
}

const folders = {cascade: 'improved-cas', folded: 'improved-fold', mixed: 'improved-mix'};
assert.equal(preview.length, 6);
for (const [variant, folder] of Object.entries(folders)) {
  const saved = join(__dirname, folder);
  const settings = dir => json(join(dir, variant + '-settings.json')).settings;
  const inputs = settings(saved);
  if (fresh) {
    const replay = settings(fresh);
    assert.deepEqual(replay.assignments, inputs.assignments, variant + ' allocations');
    assert.deepEqual(replay.generation, inputs.generation, variant + ' methods');
  }
  for (const side of ['Northern', 'Southern']) {
    const slug = variant + '-' + side;
    const zone = zones.get(side);
    const reference = preview.find(item => item.slug === slug);
    const original = json(join(saved, slug + '.json'));
    assert.deepEqual(original, reference, slug + ' preview');
    assert.deepEqual(inputs.site.zones.find(z => z.id === zone.id).polygon, zone.polygon);
    let letterHash;
    for (const dir of fresh ? [saved, fresh] : [saved]) {
      const base = join(dir, slug + '.json');
      const summary = json(base);
      const record = JSON.parse(gunzipSync(readFileSync(base + '.gz')));
      const a = checkGeometry(record, slug);
      assert.equal(summary.zone, zone.id);
      assert.equal(record.orientation.zoneId, zone.id);
      assert.equal(record.orientation.id, summary.alternativeId);
      assert.equal(record.plan.seed, inputs.territoryByZone[zone.id].controls.seed);
      letterHash ??= record.orientation.geometryHash;
      assert.equal(record.orientation.geometryHash, letterHash, slug + ' letter replay');
      assert.equal(a.geometryHash, summary.geometryHash);
      assert.equal(a.geometryHash, reference.geometryHash, slug + ' mesh replay');
      assert.deepEqual(a.validation, summary.validation);
      assert.deepEqual(a.provenance.heightRegions, summary.heights);
      assert.deepEqual(summary.heights.map(h => h.capFeet).sort((x, y) => x - y), [20, 40, 60]);
      assert(summary.heights.every(h => h.builtFeet <= h.capFeet + 0.001 && h.excessAreaFeet2 <= 0.001));
      assert(a.validation.outsideArea <= 0.001 && a.validation.protectedArea <= 0.001);
      assert(Math.abs(summary.coverage - reference.coverage) < 0.000001, slug + ' coverage');
    }
    console.log(fresh ? 'Reproduced' : 'Verified', slug, reference.coverage.toFixed(2) + '%');
  }
}
