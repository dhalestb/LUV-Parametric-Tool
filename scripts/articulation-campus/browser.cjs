const assert = require('node:assert/strict');
module.exports = async function test({
  send,
  js,
  wait,
  click,
  select,
  preview,
  errors,
  sleep
}) {
  const url = new URL('/site-development?workspace=articulation&review=campus#architectural-articulation', preview).href;
  const status = "document.querySelector('[data-campus] [role=status]')?.textContent";
  await send('Page.navigate', {
    url
  });
  await wait(status + ".includes('Models ready')");
  const count = await js("document.querySelector('.campus-viewport canvas').width");
  assert.ok(count > 200);
  await select('Building', 'Northern');
  await select('Architectural display', 'Structure and cores');
  await select('Architectural display', 'Materials');
  await select('Camera route', 'S001 observation stair landing to bay garden');
  await click('Play route');
  await sleep(250);
  await click('Pause');
  await js("document.querySelector('.campus').querySelectorAll('summary').forEach(s=>{if(s.innerText==='Saved cameras and exports')s.click()})");
  await click('Save viewpoint');
  await click('Save viewpoint');
  await click('Create path from saved cameras');
  await wait("JSON.parse(localStorage.getItem('architectural-articulation/production-2b/v1/cameras')).routes.length===1");
  await js("window.__campusFiles={};HTMLAnchorElement.prototype.click=function(){if(this.download&&this.href.startsWith('blob:'))fetch(this.href).then(r=>r.blob()).then(b=>window.__campusFiles[this.download]=b)}");
  await click('Capture 3840 px still');
  await wait("window.__campusFiles['Interface-camera.png']?.size>10000");
  assert.equal(await js("createImageBitmap(window.__campusFiles['Interface-camera.png']).then(b=>b.width)"), 3840);
  await click('Download combined GLB');
  await wait("Object.keys(window.__campusFiles).some(f=>f.endsWith('.glb'))");
  const result = await js("Object.values(window.__campusFiles).find(b=>b.type==='model/gltf-binary').arrayBuffer().then(buf=>{const v=new DataView(buf),n=v.getUint32(12,true),g=JSON.parse(new TextDecoder().decode(buf.slice(20,n+20)));return [v.getUint32(8,true)===buf.byteLength,g.scenes[0].nodes.length,g.bufferViews.every(v=>v.buffer===0&&v.byteOffset+v.byteLength<=g.buffers[0].byteLength)]})");
  assert.deepEqual(result, [true, 3, true]);
  await click('Drawings');
  await wait("document.querySelector('.campus-plate')?.naturalWidth>0");
  await click('Floor areas');
  await wait("document.querySelector('.campus')?.innerText.includes('Shared site landscape')");
  await click('Descriptor review');
  await wait("document.querySelector('.campus')?.innerText.includes('Pending')");
  await js("document.querySelectorAll('.campus summary').forEach(s=>{if(s.innerText==='Floor-by-floor Centralized confirmation')s.click()})");
  await click('Prepare developed floor review');
  await wait("Array.from(document.querySelectorAll('.campus summary')).some(s=>s.textContent.includes('Centralized · verify regions'))");
  await click('Development record');
  await wait("document.querySelector('.campus')?.innerText.includes('S015')");
  await send('Page.reload', {
    ignoreCache: false
  });
  await wait(status + ".includes('Models ready')");
  await wait("Array.from(document.querySelectorAll('.campus option')).some(o=>o.value==='Custom path 1')");
  assert.deepEqual(errors, []);
  console.log('PASS independent profile, both architectural models, isolation, materials, playback, 3840 px still, three-root GLB, drawings, schedule, descriptors and camera persistence.');
};
