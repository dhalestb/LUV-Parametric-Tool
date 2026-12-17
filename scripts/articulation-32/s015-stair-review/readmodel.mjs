import fs from 'node:fs'
import assert from 'node:assert/strict'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Box3 } from 'three'
const f=fs.readFileSync(new URL('../review/S015-Stair-Study.glb',import.meta.url))
const r=await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength),'')
assert.equal(r.scenes.length,3)
for(const sc of r.scenes) {
 const b=new Box3().setFromObject(sc), nd=sc.children
 const id=n=>n.userData.name
 console.log(sc.name,nd.length, b.min.toArray(),b.max.toArray())
 console.log(nd.filter(n=>/lid|Relief|upper floor ends|retained/.test(id(n))).map(id))
 for(const j of [1,2]){
 const flights=nd.filter(n=>id(n).startsWith('F'+j+' / going ')),pads=nd.filter(n=>id(n).startsWith('F'+j+' / platform'))
 assert.equal(flights.length,49);assert.equal(pads.length,4)
 const points=flights.map(n=>new Box3().setFromObject(n).getCenter(new Box3().min).multiplyScalar(1/.3048))
 const groups=[0,13,25,37,49]
 for(let k=0;k<4;k++){
 const part=points.slice(groups[k],groups[k+1])
 for(let i=1;i<part.length;i++){
 const {x,y,z}=part[i].clone().sub(part[i-1]);assert(Math.abs(Math.hypot(x,z)*12-[11.04,11.4][j-1])<.0002);assert((k<2?x:-x)>0.91 && y>0.55 && y<0.56)
 }}
 const levels=pads.map(n=>new Box3().setFromObject(n).max.y/.3048)
 assert(levels.every((v,k)=>Math.abs(v-[8.968781,16.196965,23.425149,30.653333][k])<.00001))
 }
}
