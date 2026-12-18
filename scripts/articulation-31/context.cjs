const p=require('./base.cjs'),T=require('three');
async function site(){
 const io=new (require('@gltf-transform/core').NodeIO)().registerExtensions(require('@gltf-transform/extensions').ALL_EXTENSIONS);
 const doc=await io.read(p.path.join(p.g.root,'samples/miami-waterfront.glb')),items=[],triangles={};
 Object.assign(p.palette,{water:['#4c8493','Bay'],road:['#9b9990','Street'],city:['#c5c2b8','Context'],site:['#bba36d','Site']});
 const names=new Set();
 doc.getRoot().getDefaultScene().traverse(node=>{
   const mesh=node.getMesh();if(!mesh)return;
   const matrix=new T.Matrix4().fromArray(node.getWorldMatrix());
   for(const prim of mesh.listPrimitives()){
     const name=[node.getName(),mesh.getName(),prim.getMaterial()?.getName()].join(' ');
     if(names.size<6)names.add(name);
     const mat=/water(?!front)/i.test(name)?'water':/road|asphalt/i.test(name)?'road':/site/i.test(name)?'site':'city';
     const pos=prim.getAttribute('POSITION'),vs=[],vec=new T.Vector3(),arr=[];
     for(let i=0;i<pos.getCount();i++)vec.fromArray(pos.getElement(i,arr)).applyMatrix4(matrix).multiplyScalar(1/.3048).toArray(vs,i*3);
     const ix=prim.getIndices()?.getArray()??Array.from({length:pos.getCount()},(_,i)=>i);
     items.push({id:name,material:mat,mesh:{positions:vs,indices:ix}});
     const pts=triangles[mat]??=[];
     for(let i=0;i<ix.length;i+=3){
       const [a,b,c]=[0,1,2].map(j=>[vs[ix[i+j]*3],vs[ix[i+j]*3+2]]);
       if(Math.max(a[0],b[0],c[0])<850||Math.min(a[0],b[0],c[0])>1550||Math.max(a[1],b[1],c[1])<-2630||Math.min(a[1],b[1],c[1])>-1610)continue;
       if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))>.15)pts.push([a,b,c].map(pt=>pt.map(p.r3)));
     }
   }
 });console.log(names,Object.entries(triangles).map(([k,v])=>[k,v.length]));
 p.save('Context',{triangles,parcel:require('../../src/components/siteDevelopment/miamiParcel.json').contour.map(pt=>pt.map(v=>v/.3048)),layers:p.read(p.campus,'Site').layers});
 return items;
}
module.exports={site};
if(require.main===module)site();
