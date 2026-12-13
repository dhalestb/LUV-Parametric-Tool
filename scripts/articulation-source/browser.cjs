const assert = require('node:assert/strict');
module.exports = async ({
  send,
  js,
  wait,
  click,
  select,
  preview,
  errors,
  sleep
}) => {
  const detail=process.argv.includes('--detail'),interiors=detail||process.argv.includes('--interiors');
  const phase=detail?'production-2b3':interiors?'production-2b2':'production-2b1';
  const url = new URL('/site-development?workspace=articulation&review='+(detail?'detail':interiors?'interiors':'source')+'#architectural-articulation', preview);
  await send('Page.navigate', {
    url: url.href
  });
  const scope = 'document.querySelector("[data-source-development]")',
    status = scope + '?.querySelector("[role=status]")?.textContent';
  await wait(status + '==="Models ready"');
  assert.ok((await js(scope + '.querySelector("canvas").width')) > 200);
  for (const [width, height] of [[1500, 1050], [800, 640]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const size = await js(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => {
      const frame = document.querySelector('[data-source-development] .campus-viewport');
      resolve([window.innerHeight, frame.clientHeight, frame.querySelector('canvas').getBoundingClientRect().height]);
    })))`);
    const [windowHeight, frameHeight, canvasHeight] = size;
    const expected = Math.min(850, Math.max(360, windowHeight * .63));
    console.log(`Preview at ${width} × ${windowHeight}: frame ${frameHeight}px, canvas ${canvasHeight}px`);
    assert.ok(Math.abs(frameHeight - expected) <= 3, `Expected a ${expected}px model viewport, got ${frameHeight}px`);
    assert.ok(Math.abs(canvasHeight - frameHeight) <= 3, 'Canvas must fit the model viewport');
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1050, deviceScaleFactor: 1, mobile: false });
  for (const version of ['original', '2b', 'removed', 'retained', 'adapted', 'reconstructed', 'added', 'final']) {
    await select('Geometry', version);
    await wait(status + '==="Models ready"');
  }
  await select('Building', 'Southern');
  if(interiors){ const first=await js(scope+'.querySelectorAll("label select") && [...'+scope+'.querySelectorAll("label")].find(l=>l.textContent.startsWith("Interior or garden viewpoint")).querySelector("select").options[1].value'); await select('Interior or garden viewpoint',first); }
  await click('Play');
  await sleep(280);
  await click('Pause');
  await click('Frame buildings');
  await send('Page.reload', {});
  await wait(status + '==="Models ready"');
  const links = await js('Array.from(' + scope + '.querySelectorAll("a")).map(a=>a.href)');
  assert.ok(links.some(v => v.endsWith('Miami-site.glb')));
  if (interiors) {
    assert.ok(links.some(v=>v.endsWith(detail?'/v1/Northern.3dm':'/v2/Typology-review.html')));
    const options=await js('Array.from('+scope+'.querySelectorAll("select option")).map(o=>o.textContent)');
    assert.equal(options.filter(s=>s.includes('exterior gallery stair')).length,detail?0:4);
    assert.equal(options.filter(s=>s.includes('upper garden promenade')).length,4);
  }
  assert.ok(links.some(v => v.endsWith('Northern.obj.gz')));
  for (const suffix of ['Report.html', 'Verification.json', detail?'Entrance.svg':interiors?'Campus-plan.svg':'Campus-ground.svg']) {
    const ok = await js("fetch(" + JSON.stringify('/architectural-articulation/'+phase+(interiors&&!detail?'/v2/':'/v1/') + suffix) + ").then(r=>r.ok)");
    assert.ok(ok, suffix + ' must reopen');
  }
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('Fresh profile reopened both models, all comparison layers, camera controls and export links.');
};
