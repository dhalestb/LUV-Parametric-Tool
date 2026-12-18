const fs=require('node:fs')
require('rhino3dm')().then(R=>{
for(const p of process.argv.slice(2)){
 const data=fs.readFileSync(p);console.log(p,data.length)
 const f=R.File3dm.fromByteArray(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));if(!f) continue
 const a=f.settings().earthAnchorPoint,lt=f.layers(),ot=f.objects()
 console.log('Anchor',a.earthBasepointLatitude,a.earthBasepointLongitude,a.modelBasePoint,a.modelNorth,a.modelEast,'units',f.settings().modelUnitSystem.value,'Objects',ot.count)
 console.log(Array.from({length:Math.min(lt.count,25)},(_,i)=>lt.get(i).name))
 const boxes={};for(let i=0;i<ot.count;i++){
 const ob=ot.get(i),name=lt.get(ob.attributes().layerIndex).name
 if(/^(site|water|parcel|survey|north|waterfront|roadways)$/i.test(name)){
 const b=ob.geometry().getBoundingBox()
 const r=boxes[name] ||= [b.min,b.max]
 r[0]=r[0].map((v,k)=>Math.min(v,b.min[k]));r[1]=r[1].map((v,k)=>Math.max(v,b.max[k]))
 }}
 console.log(boxes);f.delete()
}
})