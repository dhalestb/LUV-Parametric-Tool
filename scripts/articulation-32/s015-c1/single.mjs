import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3 } from 'three'
for(const [i,n] of ['01-Cutaway','02-Intact-Wall','03-Conditional-Passage'].entries()){const b=readFileSync('tmp/s015-c1/'+n+'.glb')
const model=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'')
if(model.scenes.length!==1) throw Error('scenes')
for(const [idx,g] of model.scenes.entries()){
 let c=0,tri=0,hold=0,trial=0;
 g.traverse(o=>{
  if(!o.isMesh)return;
  c++; if(o.name.startsWith('Hold')) hold++;if(o.name.startsWith('Trial')) trial++
  const a=o.geometry.attributes.position
  if(a.count%3 || !a.array.every(Number.isFinite)) throw Error(o.name)
  tri+=a.count/3
 })
 if(hold!==[0,2,0][i]||trial!==[0,0,1][i])throw Error('passage mismatch')
 if(tri!==[79664,594359,594111][i]) throw Error('mesh count');const bb=new Box3().setFromObject(g)
 console.log(g.name,c,tri,bb.min.toArray(),bb.max.toArray())
}

}