const p=require('./base.cjs'),{out,path,save,fs}=p;
const {raster}=require('./raster.cjs'),{perspective}=require('../articulation-interiors/views.cjs');
function slice(items,origin,rad,plan=false){
 const groups={},c=Math.cos(rad),s=Math.sin(rad),[x,y,z]=origin;
 for(const e of items){
   const {positions:q,indices:t}=e.mesh,D=new Float64Array(q.length/3);
   let pos=false,neg=false;
   for(let i=0;i<q.length;i+=3){const a=D[i/3]=plan?q[i+1]-y:(q[i+2]-z)*c-(q[i]-x)*s;if(a>=0)pos=true;else neg=true}
   if(!pos||!neg)continue;
   const key=/shaft|tread|landing|column|pier|stair|guard|handrail/.test(e.id)?'struct':e.material;
   const g=groups[key]??=[];
   for(let i=0;i<t.length;i+=3)for(let j=0;j<3;j++){
     const a=t[i+j],b=t[i+(j+1)%3];
     if((D[a]>=0)===(D[b]>=0))continue;
     const u=D[a]/(D[a]-D[b]),pt=k=>q[a*3+k]+u*(q[b*3+k]-q[a*3+k]),X=pt(0),Z=pt(2);
     g.push(p.r3(plan?X:(X-x)*c+(Z-z)*s),p.r3(plan?Z:pt(1)));
   }
 }
 return Object.fromEntries(Object.entries(groups).filter(([,g])=>g.length));
}
const views={
 S015:[[[1212.7,6.3,-2465.2],[1217,4,-2455]],[[1280,44,-2540],[1210,16,-2472]]],
 N072:[[[1284.19,6.633,-2027.73],[1279.96,4.25,-2036.78]],[[1346,27,-1980],[1260,10,-1991]]],
 N008:[[[1228.19,15.88,-1893.73],[1222,14,-1886]],[[1307,38,-1832],[1226,11,-1899]]]
};
async function draw(n,render){
 const m=p.read(out,n),all=p.meshes(out,n+'.glb'),scene=p.surveyMesh(all);
 const env=render?p.surveyMesh([...all,...await require('./context.cjs').site()]):scene;
 const create=(name,a,eye,at,w=1440)=>raster(path.relative(p.campus,path.join(out,name+'.png')),name,n,a,eye,at,false,w);
 if(!render){
   save(n+'-lower',slice(all,[0,2.62,0],0,true));
   save(n+'-gallery',slice(all,[0,5.015,0],0,true));
   for(let h of [5.45,14.75,20.23,34.75])save(n+'-'+h,slice(all,[0,h,0],0,true));
   const [x,z]=n==='Northern'?[1190,-1920]:[1190,-2350];
   create(n+'-overall',all,[x+320,390,z-164],[x,18,z]);
 }
 for(const v of p.zones.filter(z=>z.n===n)){
   const [a,b,u,w]=v.rect,x=(a+u)/2,z=(b+w)/2,id=v.id;
   const cameras=views[id].map(([eye,at])=>({eye,at}));
   if(!render){
     const items=p.meshes(out,id+'.glb'),q=p.read(out,id).study;
     const rad=v.angle*Math.PI/180;
     const lines=[{origin:v.origin,rad},{origin:v.id==='S015'?[1216.55,0,-2455.46]:v.id==='N072'?[1260,0,-1960]:[1236,0,-1919.6],rad:v.id==='S015'?.49:v.id==='N072'?Math.PI/2:0}];
     const background=lines.map(l=>slice(items,[l.origin[0]-Math.sin(l.rad)*5.5,l.origin[1],l.origin[2]+Math.cos(l.rad)*5.5],l.rad));
     save(id+'-cuts',{cameras,lines,background,plan:v.levels.map(h=>slice(items,[0,h+3.83,0],0,true)),low:v.levels.map(h=>slice(items.filter(e=>e.space!==n),[0,h+1.37,0],0,true)),sections:lines.map(l=>slice(items,l.origin,l.rad))});
     create(id+'-axon',items,[x+168,159,z-104],[x,12,z],1720);
     create(id+'-front',items,[x+160,12,z],[x,12,z]);
     const original=p.meshes(p.previous,n+'-original.glb');
     save(id+'-parentCuts',{plan:v.levels.map(h=>slice(original,[0,h+3.83,0],0,true)),sections:lines.map(l=>slice(original,l.origin,l.rad))});

   }
   if(render)cameras.forEach((c,i)=>perspective(i?env:scene,c,id+'-'+(i?'exterior':'interior')+(render?'':'-draft')+'.png',render?1730:370,!!render,out));
 }
 scene.g.dispose();
}
draw(process.argv[2],process.argv[3]);
