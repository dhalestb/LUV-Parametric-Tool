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
  const url = new URL('/site-development?workspace=articulation&review=source#architectural-articulation', preview);
  await send('Page.navigate', {
    url: url.href
  });
  const scope = 'document.querySelector("[data-source-development]")',
    status = scope + '?.querySelector("[role=status]")?.textContent';
  await wait(status + '==="Models ready"');
  assert.ok((await js(scope + '.querySelector("canvas").width')) > 200);
  for (const version of ['original', '2b', 'removed', 'retained', 'adapted', 'reconstructed', 'added', 'final']) {
    await select('Geometry', version);
    await wait(status + '==="Models ready"');
  }
  await select('Building', 'Southern');
  await click('Play');
  await sleep(280);
  await click('Pause');
  await click('Frame buildings');
  await send('Page.reload', {});
  await wait(status + '==="Models ready"');
  const links = await js('Array.from(' + scope + '.querySelectorAll("a")).map(a=>a.href)');
  assert.ok(links.some(v => v.endsWith('Miami-site.glb')));
  assert.ok(links.some(v => v.endsWith('Northern.obj.gz')));
  for (const suffix of ['Report.html', 'Verification.json', 'Campus-ground.svg']) {
    const ok = await js("fetch(" + JSON.stringify('/architectural-articulation/production-2b1/v1/' + suffix) + ").then(r=>r.ok)");
    assert.ok(ok, suffix + ' must reopen');
  }
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log('Fresh profile reopened both models, all comparison layers, camera controls and export links.');
};
