const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict');
const {out,read,meshes,save,palette,checkpoint,bounds,hash,r3}=require('./base.cjs');
const world=(x,y,z)=>[x,-z,y];
function layer(e){
  if(/^(S015|N072|N008)$/.test(e.space)) return '35 '+e.id.split(' / ').slice(0,2).join(' - ');
  if(e.space==='G01'||/-T\d$/.test(e.space)||e.space.startsWith('path-'))return '60 Landscape '+e.space;
  if(e.id.includes('stair fittings')||/tread|lift|stair|landing/.test(e.id))return '20 Vertical access';
  if(/return frame|recessed return glass/.test(e.id))return '12 Windows and frames';
  if(/^[NS]-\d\d$/.test(e.space)){
    if(/light|hanger|diffuser/.test(e.id))return '50 Lighting '+e.space;
    if(/pocket|jamb|leaf|return|spine|track|lever/.test(e.id))return '30 Partitions '+e.space;
    if(/finish|sill|window|beam|ceiling/.test(e.id))return '31 Finishes '+e.space;
    return '40 Equipment and furniture '+e.space;
  }
  return e.space==='Original gallery envelope'?'11 Restored gallery':'10 '+e.space.split('/')[0];
}
async function export3dm(name){
  const rh=await require('rhino3dm')(),doc=new rh.File3dm(),m=read(out,name);
  const items=meshes(out,m.file),profiles=JSON.parse(z.gunzipSync(fs.readFileSync(path.join(out,name+'-profiles.json.gz'))));
  doc.settings().modelUnitSystem=rh.UnitSystem.Feet;
  doc.settings().modelAbsoluteTolerance=.0001;
  const mats={},layers={},objects=doc.objects(),color=hex=>({r:parseInt(hex.slice(1,3),16),g:parseInt(hex.slice(3,5),16),b:parseInt(hex.slice(5),16),a:255});
  for(const [key,[hex,label]] of Object.entries(palette)){
    const mat=new rh.Material();mat.name=label;mat.diffuseColor=color(hex);
    if(key==='glass')mat.transparency=.58;
    if(key==='light')mat.emissionColor=color(hex);
    mats[key]=doc.materials().add(mat);mat.delete();
  }
  let editable=0,invalid=0,meshCount=0,degenerate=0;
  const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
  for(const e of items){
    const a=new rh.ObjectAttributes(),label=layer(e);
    if(!(label in layers))layers[label]=doc.layers().addLayer(label,color(palette[e.material][0]));
    a.name=e.id;a.layerIndex=layers[label];a.materialIndex=mats[e.material];a.materialSource=rh.ObjectMaterialSource.MaterialFromObject;
    const zone=m.regions.find(v=>v.id===e.space);
    for(const [k,v] of Object.entries({source:e.id,space:e.space,role:e.role,material:e.material,sector:zone?.sector,typology:zone?.typology,origin:zone?.source,checkpoint}))if(v)a.setUserString(k,v);
    let geometry;
    const native=profiles[e.id],bb=bounds(e.mesh),min=world(bb.lo[0],bb.lo[1],bb.hi[2]),max=world(bb.hi[0],bb.hi[1],bb.lo[2]);
    for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],min[i]);hi[i]=Math.max(hi[i],max[i]);}
    if(native){
      const {loop,y,h}=native,pts=loop.map(([x,z])=>world(x,y,z));
      if(pts.reduce((s,[x,v],i)=>s+x*pts[(i+1)%pts.length][1]-v*pts[(i+1)%pts.length][0],0)<0)pts.reverse();
      const curve=new rh.PolylineCurve([...pts,pts[0]]);
      const plane=rh.Plane.worldXY();plane.origin=[0,0,y];geometry=rh.Extrusion.createWithPlane(curve,plane,h,true);curve.delete();
      if(!geometry?.isValid)throw Error('Invalid extrusion '+e.id);
      const box=geometry.getBoundingBox();
      if(box.min.some((v,i)=>Math.abs(v-min[i])>.001)||box.max.some((v,i)=>Math.abs(v-max[i])>.001))throw Error('Placement '+e.id);
      objects.addExtrusion(geometry,a);editable++;
    }else{
      geometry=new rh.Mesh();
      const v=geometry.vertices(),uv=geometry.textureCoordinates(),faces=geometry.faces(),{positions:p,indices:ix}=e.mesh;
      for(let i=0;i<p.length;i+=3){v.add(...world(p[i],p[i+1],p[i+2]));uv.add(p[i]/4,(p[i+1]-p[i+2])/4);}
      for(let i=0;i<ix.length;i+=3)faces.addTriFace(ix[i],ix[i+1],ix[i+2]);
      const n=faces.count;
      faces.cullDegenerateFaces();degenerate+=n-faces.count;
      v.cullUnused();geometry.normals().computeNormals();geometry.compact();
      if(!geometry.isValid){if(invalid<3)console.warn(e.id,geometry.isValidWithLog);invalid++;}
      objects.addMesh(geometry,a);meshCount++;
      v.delete();uv.delete();faces.delete();
    }
    geometry.delete();a.delete();
  }
  const file=path.join(out,name+'.3dm');
  fs.writeFileSync(file,doc.toByteArray());doc.delete();
  const reopened=rh.File3dm.fromByteArray(fs.readFileSync(file));
  assert.equal(reopened.objects().count,items.length);
  assert.equal(reopened.settings().modelUnitSystem.value,rh.UnitSystem.Feet.value);
  const bb=reopened.objects().getBoundingBox();
  const maxError=Math.max(...bb.min.map((v,i)=>Math.abs(v-lo[i])),...bb.max.map((v,i)=>Math.abs(v-hi[i])));
  assert(maxError<.003,'Rhino bounds changed '+maxError);
  const report={name,version:rh.Version,units:'feet',axes:'X, -Z, Y',sha256:hash(file),layers:Object.keys(layers).length,editable,meshCount,invalid,degenerate,objects:items.length,worldBounds:[lo,hi],maxError};
  save(name+'-rhino',report);console.log(report);reopened.delete();
}
export3dm(process.argv[2]).catch(e=>{console.error(e.message,e.stack?.slice(0,450));process.exitCode=1;});
