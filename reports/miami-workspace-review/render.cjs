// Draw the emitted meshes in registered site coordinates, without changing the models.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const {createCanvas,ImageData}=require('@napi-rs/canvas');
const palette=require('../../scripts/presentation/design7-colors.json').swatches;
const colors=palette.map(s=>s.hex);
const root=__dirname, dest=path.join(root,'views');
fs.mkdirSync(dest,{recursive:true});
const variants={cascade:'Cascaded Terraced Plates',folded:'Folded Undulating Work Surface',mixed:'Seven typologies'};
const zones=['Northern','Southern'];
const folders={cascade:'improved-cas',folded:'improved-fold',mixed:'improved-mix'};
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:1,minimumFractionDigits:1});
const all=[];
function render(record,view){
 const o=record.orientation,a=record.design.architecture;
 const site=o.site.zones.find(z=>z.id===o.zoneId);
 const datum=o.parameters.datum;
 const W=1800,H=1280;
 const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
 const center=o.frame.center;
 const plan=view==='plan',cut=view==='cut',letters=view==='letters';
 const phi=plan?Math.PI/2:0.62, yaw=plan?0:0.51;
 const cp=Math.cos(phi),sp=Math.sin(phi),cy=Math.cos(yaw),sy=Math.sin(yaw);
 const pos=(x,y,z)=>{
  x-=center[0];z-=center[1];y-=datum;
  return [x*sy-z*cy,(x*cy+z*sy)*sp-y*cp,(x*cy+z*sy)*cp+y*sp,y];
 };
 const box=site.polygon.flatMap(([x,z])=>[pos(x,datum,z),pos(x,datum+(plan?0:cut?13:60),z)]);
 const range=i=>[Math.min(...box.map(p=>p[i])),Math.max(...box.map(p=>p[i]))];
 const [x0,x1]=range(0),[y0,y1]=range(1);
 const scale=Math.min((W-85)/(x1-x0),(H-90)/(y1-y0));
 const point=(x,y,z)=>{const p=pos(x,y,z);return [W/2+(p[0]-(x0+x1)/2)*scale,H/2+(p[1]-(y0+y1)/2)*scale,p[2],p[3]];};
 ctx.fillStyle=colors[10];ctx.fillRect(0,0,W,H);
 function line(ring,fill,stroke,weight){
  ctx.beginPath();
  for(const [x,z] of ring){const [u,v]=point(x,datum,z);ctx.lineTo(u,v);}
  ctx.closePath();ctx.lineJoin='round';
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke();}
 }
 line(site.polygon,colors[8],colors[9],4);
 const img=ctx.getImageData(0,0,W,H),buf=img.data;
 const depth=new Float32Array(W*H).fill(-Infinity),norm=new Uint8Array(W*H);
 const meshes=letters?o.components.map(l=>l.mesh):[a.architecture];
 for(const mesh of meshes){
  const pts=[],p=mesh.positions,it=mesh.indices;
  for(let i=0;i<p.length;i+=3)pts.push(point(p[i],p[i+1],p[i+2]));
  for(let i=0;i<it.length;i+=3){
   const u=pts[it[i]],v=pts[it[i+1]],w=pts[it[i+2]];
   if(cut&&Math.min(u[3],v[3],w[3])>13)continue;
   const ax=v[0]-u[0],ay=v[1]-u[1],az=(v[2]-u[2])*scale;
   const bx=w[0]-u[0],by=w[1]-u[1],bz=(w[2]-u[2])*scale;
   const det=ax*by-bx*ay;
   if(Math.abs(det)<.00001)continue;
   const nx=ay*bz-by*az,ny=az*bx-bz*ax;
   const shade=plan?1:.66+.34*(det*.56-nx*.4-ny*.73)*Math.sign(det)/Math.hypot(nx,ny,det);
   const xMin=Math.max(0,Math.floor(Math.min(u[0],v[0],w[0]))),xMax=Math.min(W-1,Math.ceil(Math.max(u[0],v[0],w[0])));
   const yMin=Math.max(0,Math.floor(Math.min(u[1],v[1],w[1]))),yMax=Math.min(H-1,Math.ceil(Math.max(u[1],v[1],w[1])));
   for(let j=yMin;j<=yMax;j++)for(let k=xMin;k<=xMax;k++){
    const x=k+.5-u[0],y=j+.5-u[1],r=(x*by-y*bx)/det,s=(ax*y-ay*x)/det;
    if(r<0||s<0||r+s>1)continue;
    const t=1-r-s,at=k+j*W,d=t*u[2]+r*v[2]+s*w[2],h=t*u[3]+r*v[3]+s*w[3];
    if(d<=depth[at]||(cut&&h>13))continue;
    depth[at]=d;norm[at]=shade*240;
    const rgb=palette[letters?9:cut?(h>7?0:h>3?2:4):h>40?0:h>20?2:4].rgb;
    for(let q=0;q<3;q++)buf[4*at+q]=rgb[q]*shade;
   }
  }
 }
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
  const i=x+y*W,d=depth[i];if(!Number.isFinite(d))continue;
  if([i+1,i-1,i+W,i-W].some(j=>d-depth[j]>.8||norm[i]-norm[j]>20)){
   for(let q=0;q<3;q++)buf[4*i+q]*=.45;
  }
 }
 ctx.putImageData(new ImageData(buf,W,H),0,0);
 if(plan){
  for(const t of record.plan.territories)for(const ring of t.contours)line(ring,null,colors[9],2.5);
  line(site.polygon,null,colors[9],4);
  ctx.fillStyle=colors[0];ctx.fillRect(50,H-44,scale*50,4);ctx.fillRect(50,H-55,3,15);ctx.fillRect(50+scale*50,H-55,3,15);
  ctx.font='25px Arial';ctx.fillText('50 ft',50,H-65);
 }
 return canvas;
}
for(const [name,title] of Object.entries(variants)){
 const board=createCanvas(2160,2570),ctx=board.getContext('2d');
 ctx.fillStyle=colors[10];ctx.fillRect(0,0,2160,2570);
 const text=(t,x,y,size,i=0,bold=false)=>{ctx.fillStyle=colors[i];ctx.font=(bold?'bold ':'')+size+'px Arial';ctx.fillText(t,x,y);};
 text('MIAMI    /    WORKSPACE REVIEW                                    '+(name==='mixed'?'07 TYPOLOGIES':'INDEPENDENT STUDY'),60,58,24,9,true);
 text(title,60,134,62,0,true);
 text('Plan   /   Axonometric   /   13 ft cutaway     •     Gold outlines mark assigned territory',60,186,28,1);
 for(const [i,zone] of zones.entries()){
  const slug=name+'-'+zone,base=path.join(root,folders[name],slug);
  const m=JSON.parse(fs.readFileSync(base+'.json')),record=JSON.parse(z.gunzipSync(fs.readFileSync(base+'.json.gz')));
  all.push(m);
  const x=60+1040*i;
  text(zone+' Cluster',x,264,40,2,true);
  text(m.coverage.toFixed(2)+'%',x+755,264,43,9,true);
  text(fmt(m.footprint)+' ft² projected     /     '+fmt(m.unused)+' ft² unused',x,310,30);
  for(const [j,view] of ['plan','axon','cut','letters'].entries()){
   const panel=render(record,view);
   fs.writeFileSync(path.join(dest,slug+'-'+view+'.png'),panel.toBuffer('image/png'));
   if(j<3)ctx.drawImage(panel,x,327+705*j,980,697);
  }
  console.log(slug);
 }
 for(const [idx,[label,sw]] of [['Unused ground',8],['Up to 20 ft',4],['Above 20 to 40 ft',2],['Above 40 ft',0]].entries()){
  const x=60+idx*455;
  ctx.fillStyle=colors[sw];ctx.fillRect(x,2475,42,27);text(label,x+58,2499,27,1);
 }
 text('13 ft cutaway shows the lower construction only. The height key applies to the plan and full axonometric.',60,2544,24,1);
 fs.writeFileSync(path.join(dest,name+'.png'),board.toBuffer('image/png'));
}
fs.writeFileSync(path.join(dest,'measures.json'),JSON.stringify(all,null,2));
