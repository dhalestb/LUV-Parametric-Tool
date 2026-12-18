const p=require('./base.cjs'),{out,read,fs,path,save}=p,T=require('three');
const {raster}=require('./raster.cjs');
const W=2600,H=W*.65,bb={lo:[1060,0,-2535],hi:[1345,61,-1750]},eye=[1750,530,-2340],at=[1200,0,-2140];
const back=new T.Vector3(...eye).sub(new T.Vector3(...at)).normalize(),right=new T.Vector3(0,1,0).cross(back).normalize(),up=back.clone().cross(right);
const project=v=>{const a=new T.Vector3(...v).sub(new T.Vector3(...at));return [a.dot(right),-a.dot(up)]};
const points=[];
for(const a of [bb.lo,bb.hi])for(const b of [bb.lo,bb.hi])for(const c of [bb.lo,bb.hi])points.push(project([a[0],b[1],c[2]]));
const [x,y]=[0,1].map(i=>points.map(a=>a[i])),w=Math.max(...x)-Math.min(...x),h=Math.max(...y)-Math.min(...y);
const scale=Math.min((W-72)/w,(H-60)/h);
const all=p.meshes(out,'Campus.glb');
raster(path.relative(p.campus,path.join(out,'Exchange.png')),'Exchange','Both',all,eye,at,false,W,bb);
const colors=Object.values(require('./palette.json').sectors);
const key=Object.fromEntries(['biotech','finance','technology','manufacturing','design','shared'].map((s,i)=>[s,'sector'+i]));
Object.values(key).forEach((k,i)=>p.palette[k]=[colors[i],k]);
const buildings=['Northern','Southern'].map(name=>read(out,name));
for(const b of buildings)for(const r of b.regions){
 const plan=p.boundary(r.footprint);
 const parts=all.filter(e=>e.space===b.name+'/'+r.id);
 for(const a of parts)a.material=key[r.sector];
}
const filter=all.filter(e=>!buildings.some(b=>e.space===b.name+'/'+b.name||e.space===b.name+'/Original gallery envelope'));
raster(path.relative(p.campus,path.join(out,'Systems.png')),'Systems','Both',filter,eye,at,false,W,bb);
for(const t of ['Structure','Landscape']){
 const view=all.filter(e=>t==='Structure'?/shaft|tread|landing|stair|column|riser|wall|partition|support|lift|pier|roof support/.test(e.id):/soil|root|tree|frond|garden|plant|leaf|terrace|waterproof|walking|seating|paving|topping|crown|approach|bench|planter/i.test(e.id));
 raster(path.relative(p.campus,path.join(out,t+'.png')),t,'Both',view,eye,at,false,W,bb);
}
const review=read(out,'Review');
save('Projection',{W,H,at,right:right.toArray(),up:up.toArray(),scale,cx:Math.min(...x)+w/2,cy:Math.min(...y)+h/2});
save('Cameras',{units:'world feet Y up',tracks:review.series.concat(review.landscapeRoutes),frames:p.zones.map(v=>[v.id,read(out,v.id+'-cuts').cameras])});
async function fabrication(){
 for(const v of p.zones){
   const ctx=await p.context(v.n),f=ctx.f,[x,z,u,w]=v.rect,t=304.8/v.scale;
   const parts=p.meshes(out,v.id+'.glb'),index=[];
   const groups={shell:[],joinery:[],furniture:[]};
   for(const e of parts){
     if(/frond|leaf|groundcover|canopy|soil|light/.test(e.material)||/hanger|suspension|diffuser/.test(e.id))continue;
     const a=p.bounds(e.mesh),d=a.hi.map((h,i)=>(h-a.lo[i])*t);
     const group=e.space===v.n||e.space==='Original gallery envelope'||/floor finish|ceiling integrated|roof \/|landing|lift shaft/.test(e.id)?'shell':/stair|screen|glass|partition|jamb|spine|bank infill|sill|beam/.test(e.id)?'joinery':'furniture';
     if(Math.min(...d)<.5&&group!=='shell')continue;
     groups[group].push(e);
   }
   for(const [name,els] of Object.entries(groups)){
     const count=els.reduce((s,e)=>s+e.mesh.indices.length/3,0),bytes=Buffer.alloc(84+50*count);
     let i=0;
     for(const e of els){
       const {positions:P,indices:I}=e.mesh;
       const pt=j=>new T.Vector3(P[j*3]-x,w-P[j*3+2],P[j*3+1]-ctx.m.datum).multiplyScalar(t);
       const first=i;
       for(let j=0;j<I.length;j+=3){
         const a=pt(I[j]),b=pt(I[j+1]),c=pt(I[j+2]),dir=b.clone().sub(a).cross(c.clone().sub(a));
         if(dir.lengthSq()<1e-11)continue;
         const values=[dir.normalize(),a,b,c].flatMap(t=>t.toArray());
         values.forEach((v,k)=>bytes.writeFloatLE(v,84+50*i+4*k));i++;
       }
       index.push({group:name,id:e.id,first,count:i-first});
     }
     bytes.writeUInt32LE(i,80);fs.writeFileSync(path.join(out,v.id+'-'+name+'.stl'),bytes.subarray(0,84+i*50));
   }
   save(v.id+'-assembly',{scale:v.scale,units:'mm',origin:[x,ctx.m.datum,w],axes:'X,-Z,Y',dimensions:[(u-x)*t,(w-z)*t],index});
   ctx.dispose();
 }
}
fabrication();
