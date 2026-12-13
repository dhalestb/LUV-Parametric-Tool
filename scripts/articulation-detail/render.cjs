const {NodeIO}=require('@gltf-transform/core');
const {out,read,meshes,save,hash,palette}=require('./project.cjs');
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {once}=require('node:events');
const T=require('three');
function attributes(p,ix){
  const positions=new Float32Array(ix.length*3),normals=new Float32Array(ix.length*3),uv=new Float32Array(ix.length*2);
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3();
  for(let i=0;i<ix.length;i+=3){
    a.fromArray(p,ix[i]*3);b.fromArray(p,ix[i+1]*3);c.fromArray(p,ix[i+2]*3);
    T.Triangle.getNormal(a,b,c,n);if(!n.lengthSq())n.set(0,1,0);
    const axis=Math.abs(n.y)>.65?1:Math.abs(n.x)>Math.abs(n.z)?0:2;
    for(let j=0;j<3;j++){
      const k=i+j,pt=[a,b,c][j];
      pt.toArray(positions,k*3);n.toArray(normals,k*3);
      uv[k*2]=(axis===0?-pt.z:pt.x)*.25;
      uv[k*2+1]=(axis===1?-pt.z:pt.y)*.25;
    }
  }
  return [positions,normals,uv];
}
async function render(name){
  const io=new NodeIO(),doc=await io.read(path.join(out,name+'.glb')),root=doc.getRoot();
  const buffer=root.listBuffers()[0],file=path.join(out,name+'-render.glb');
  const obj=fs.createWriteStream(path.join(out,name+'.obj.gz')),zip=z.createGzip({level:3});zip.pipe(obj);
  zip.write('# The Interface • world feet • Y up\nmtllib Miami.mtl\n');
  let base=1;
  for(const node of root.listNodes()){
    if(!node.getMesh())continue;
    const {material,elements}=node.getExtras();
    const pr=node.getMesh().listPrimitives()[0],pos=pr.getAttribute('POSITION'),ix=pr.getIndices();
    const [p,n,uv]=attributes(pos.getArray(),ix.getArray());
    for(const [attr,type,data] of [['POSITION','VEC3',p],['NORMAL','VEC3',n],['TEXCOORD_0','VEC2',uv]]){
      pr.setAttribute(attr,doc.createAccessor().setType(type).setArray(data).setBuffer(buffer));
    }
    pr.setIndices(null);ix.dispose();pos.dispose();
    if(material==='light')pr.getMaterial().setEmissiveFactor([1,.83,.53]);
    if(['brass','steel','graphite'].includes(material))pr.getMaterial().setMetallicFactor(.68).setRoughnessFactor(.38);
    let s='';
    for(const [id,offset,count] of elements){
      s+='o '+id.replace(/\s+/g,'_')+'_'+base+'\nusemtl '+material+'\n';
      for(let i=offset;i<offset+count;i+=3){
        for(let j=i;j<i+3;j++){
          const k=j*3;
          s+='v '+p[k]+' '+p[k+1]+' '+p[k+2]+'\nvt '+uv[j*2]+' '+uv[j*2+1]+'\nvn '+n[k].toFixed(6)+' '+n[k+1].toFixed(6)+' '+n[k+2].toFixed(6)+'\n';
        }
        s+='f '+[base,base+1,base+2].map(v=>[v,v,v].join('/')).join(' ')+'\n';base+=3;
        if(s.length>262144){if(!zip.write(s))await once(zip,'drain');s='';}
      }
    }
    if(s&&!zip.write(s))await once(zip,'drain');
  }
  zip.end();await once(obj,'close');
  await io.write(file,doc);
  const restored=await io.read(file);
  let vertices=0;
  for(const mesh of restored.getRoot().listMeshes())for(const p of mesh.listPrimitives()){
    const count=p.getAttribute('POSITION').getCount();
    for(const a of ['NORMAL','TEXCOORD_0'])if(p.getAttribute(a)?.getCount()!==count||!p.getAttribute(a).getArray().every(Number.isFinite))throw Error(a);
    vertices+=count;
  }
  if(vertices!==base-1||vertices!==read(out,name).triangles*3)throw Error('Incomplete export');
  save(name+'-render',{triangles:vertices/3,normalVertices:vertices,uvVertices:vertices,glb:hash(file),obj:hash(path.join(out,name+'.obj.gz'))});
  console.log(name,vertices/3,'triangles');
}
render(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1;});
