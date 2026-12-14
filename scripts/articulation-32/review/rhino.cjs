const fs=require('node:fs'),assert=require('node:assert/strict');
const d='public/architectural-articulation/production-3.2/v1/',out=d+'review/';
async function main(){
 const rh=await require('rhino3dm')(),doc=rh.File3dm.fromByteArray(fs.readFileSync(d+'Landscape.3dm'));
 const base=doc.objects().count,b=fs.readFileSync(out+'Landscape.glb'),size=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+size));
 function view(index,Type,n){
   const a=j.accessors[index];return new Type(b.buffer,b.byteOffset+28+size+j.bufferViews[a.bufferView].byteOffset,n*a.count)
 }
 const layer=doc.layers().addLayer('Crown transitions',{r:207,g:197,b:176,a:255});
 for(const node of j.nodes.slice(-4)){
  const m=j.meshes[node.mesh].primitives[0],p=view(m.attributes.POSITION,Float32Array,3),idx=view(m.indices,Uint32Array,1);
  const mesh=new rh.Mesh(),v=mesh.vertices(),f=mesh.faces(),a=new rh.ObjectAttributes();
  for(let i=0;i<p.length;i+=3)v.add(p[i],-p[i+2],p[i+1]);
  for(let i=0;i<idx.length;i+=3)f.addTriFace(idx[i],idx[i+1],idx[i+2]);
  mesh.normals().computeNormals();assert(mesh.isValid);
  a.name=node.name;a.layerIndex=layer;
  const mat=new rh.Material();mat.name=node.extras.material;
  const [r,g,blue]=j.materials[m.material].pbrMetallicRoughness.baseColorFactor.map(x=>Math.round(255*x**(1/2.2)));
  mat.diffuseColor={r,g,b:blue,a:255};a.materialIndex=doc.materials().add(mat);a.materialSource=rh.ObjectMaterialSource.MaterialFromObject;
  doc.objects().addMesh(mesh,a);
 }
 fs.writeFileSync(out+'Landscape.3dm',doc.toByteArray());
 const check=rh.File3dm.fromByteArray(fs.readFileSync(out+'Landscape.3dm'));
 assert.equal(check.objects().count,base+4);assert.equal(check.settings().modelUnitSystem.value,rh.UnitSystem.Feet.value);
 console.log(base,check.objects().count,check.layers().count);
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
