import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3 } from 'three'
const b=readFileSync('tmp/s015-c1/review/S015-C1-Coordination.glb')
const model=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')
if(model.scenes.length!==3) throw Error('scenes')
for(const [idx,g] of model.scenes.entries()){
 let c=0,tri=0,hold=0,trial=0;
 g.traverse(o=>{
  if(!o.isMesh)return;
  c++; if(o.name.startsWith('Hold')) hold++;if(o.name.startsWith('Trial')) trial++
  const a=o.geometry.attributes.position
  if(a.count%3 || !a.array.every(Number.isFinite)) throw Error(o.name)
  tri+=a.count/3
 })
 if(hold!==[0,2,0][idx]||trial!==[0,0,1][idx])throw Error('passage mismatch')
 const bb=new Box3().setFromObject(g)
 console.log(g.name,c,tri,bb.min.toArray(),bb.max.toArray())
}
