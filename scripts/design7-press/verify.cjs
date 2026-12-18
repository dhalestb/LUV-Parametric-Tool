// Standalone checkout test. No private archive required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {loadImage} = require('@napi-rs/canvas');
const root = path.join(__dirname, '../../public');
const catalog = JSON.parse(fs.readFileSync(path.join(root,'presentation-assets/index.json')));
async function main(){
  const ids = catalog.tabGroups.flat();
  assert.deepEqual(catalog.tabOrder,ids);
  assert.equal(ids.length,57);
  assert.equal(new Set(ids).size,57);
  assert.equal(catalog.press[ids[0]].title,'Namba Parks');
  assert.match(catalog.press[ids[36]].title,/Gathering Space Cluster/);
  assert.ok(!ids.includes('pdf-prospera-summary-22x11'));
  const full = new Set();
  for(const [i,id] of ids.entries()){
    const r = catalog.press[id];
    assert.equal(r.number,i+1);
    assert.match(r.quality,/^[ABCDE]$/);
    for(const [tier,width] of [['thumb',500],['preview',2560],['full',7407]]){
      const bytes=fs.readFileSync(path.join(root,r[tier]));
      const im=await loadImage(bytes);
      assert.deepEqual([im.width,im.height],[width,Math.round(width*2160/7407)],r[tier]);
      if(tier==='full')full.add(createHash('sha256').update(bytes).digest('hex'));
    }
  }
  assert.equal(full.size,ids.length);
  console.log('Verified 57 unique boards and 171 decoded WebPs in presentation order.');
}
main().catch(err=>{console.error(err);process.exitCode=1});
