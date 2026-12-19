/* Orthographic drawings of the approved site meshes. Plan coordinates are Z right, X down. */
const fs=require('fs'),zlib=require('zlib'),sharp=require('sharp'),assert=require('assert')
const dir='tmp/site-types/',root='public/architectural-articulation/production-3.2/v1/'
fs.mkdirSync(dir,{recursive:true})
const land=JSON.parse(fs.readFileSync(root+'Landscape.json')),rules=JSON.parse(fs.readFileSync(root+'review/Rules.json'))
const groups={}, base=.653332465978322
for(const [name,s] of Object.entries(land.source)){
 const d=JSON.parse(zlib.gunzipSync(fs.readFileSync('public/approved-miami-clusters/'+s.savedCluster.slice(0,8)+'.json.gz')))
 assert.equal(d.orientation.id,s.savedCluster)
 const key=m=>m.id.startsWith('boundary-')?'flat-deep-plan-plate':m.id.split('/')[0]
 for(const [id,info] of Object.entries(rules[name].rules)){
  const arch=d.design.architecture.components.filter(m=>key(m)===id),src=d.orientation.components.filter(m=>key(m)===id)
  assert.equal(src.length,info.source.sourceCount)
  for(let l of 'LUV') assert.equal(src.filter(m=>m.letter===l).length,info.population[l]||0)
  ;(groups[id]??={})[name]={arch,src}
 }
}
const clamp=v=>Math.max(0,Math.min(1,v))
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*clamp(t))
async function render(file,obs,w,h,angle,el,mode,fixed){
 const c=Math.cos(angle),s=Math.sin(angle),u=Math.cos(el),v=Math.sin(el)
 const X=[],Y=[],Z=[],I=[],C=[]
 let l=Infinity,r=-l,t=l,b=r
 for(const o of obs){
  const k=X.length,{positions:p,indices:f}=o.mesh
  for(let i=0;i<p.length;i+=3){
   const a=p[i+2]+2518,d=p[i]-1060,y=p[i+1]-base
   const x=c*a+s*d,g=c*d-s*a,q=g*v-y*u
   X.push(x);Y.push(q);Z.push(g*u+y*v)
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,q);b=Math.max(b,q)
  }
  for(let i=0;i<f.length;i+=3){I.push(k+f[i],k+f[i+1],k+f[i+2]);C.push(o.letter||'')}
 }
 const scale=fixed?.[2]||Math.min(w/(r-l),h/(b-t))*(mode==='axon'?.91:.96)
 const x0=fixed?.[0]??((l+r-w/scale)/2),y0=fixed?.[1]??((t+b-h/scale)/2)
 for(let j=0;j<X.length;j++){X[j]=(X[j]-x0)*scale;Y[j]=(Y[j]-y0)*scale;Z[j]*=scale}
 const z=new Float32Array(w*h).fill(-1e6),buf=Buffer.alloc(w*h*4),shade=new Float32Array(w*h)
 for(let p=0;p<I.length;p+=3){
  const a=I[p],b=I[p+1],d=I[p+2],x=X[a],y=Y[a],q=Z[a],A=X[b]-x,B=Y[b]-y,D=X[d]-x,E=Y[d]-y,F=Z[b]-q,G=Z[d]-q
  const det=A*E-B*D
  if(Math.abs(det)<1e-6)continue
  const x1=Math.max(0,Math.ceil(Math.min(x,X[b],X[d]))),x2=Math.min(w-1,Math.floor(Math.max(x,X[b],X[d]))),y1=Math.max(0,Math.ceil(Math.min(y,Y[b],Y[d]))),y2=Math.min(h-1,Math.floor(Math.max(y,Y[b],Y[d])))
  const nx=(B*G-E*F)/det,ny=(F*D-A*G)/det
  const lum=(.34-.43*nx-.81*ny)/Math.hypot(nx,ny,1)
  for(let j=y1;j<=y2;j++)for(let i=x1;i<=x2;i++){
    const m=((i-x)*E-(j-y)*D)/det,n=((j-y)*A-(i-x)*B)/det
    if(m<0||n<0||m+n>1)continue
    const ix=j*w+i,val=q+m*F+n*G+(C[p/3]&&mode==='plan'?100*scale:0)
    if(val<=z[ix])continue
    z[ix]=val;shade[ix]=lum;buf[ix*4+3]=C[p/3]?254:255
  }
 }
 const occlusion=[-1,1,-w,w,w-1,w+1,-w-1,-w+1]
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const ix=j*w+i,depth=z[ix]
  if(depth< -1e5)continue
  let ao=0,edge=0
  for(const o of occlusion){
   const near=z[ix+o]
   if(Math.abs(near-depth)>3||Math.abs(shade[ix+o]-shade[ix])>.35)edge++
   for(const rad of [4,10,24,50])ao+=clamp((z[ix+rad*o]-depth)/rad-.5)
  }
  const letter=buf[ix*4+3]===254,lum=shade[ix]
  let col=mode==='axon'?mix([85,105,119],[255,251,239],.43+.66*lum)
   :letter?mix([162,105,28],[255,222,127],.53+.56*lum)
   :mode==='plan'?mix([4,82,113],[127,213,236],depth/scale/66)
   :mix([14,94,126],[172,227,244],.32+.72*lum)
  const factor=(1-ao*.021)*(1-(edge>0?(mode==='plan'?.41:.25):0))
  for(let k=0;k<3;k++)buf[ix*4+k]=Math.round(col[k]*factor)
  buf[ix*4+3]=255
 }
 const pic=sharp(buf,{raw:{width:w,height:h,channels:4}})
 if(mode==='axon'){
   let shadow=await pic.clone().extractChannel(3).blur(22).raw().toBuffer()
   const ground=Buffer.alloc(w*h*3)
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){let a=shadow[(j-20)*w+i-17]*.19||0;for(let k=0;k<3;k++)ground[(j*w+i)*3+k]=[221,219,211][k]-a}
   await sharp(ground,{raw:{width:w,height:h,channels:3}}).composite([{input:buf,raw:{width:w,height:h,channels:4}}]).png().toFile(dir+file+'.png')
 }else await pic.png().toFile(dir+file+'.png')
}
async function main(){
 for(const [id,pair] of Object.entries(groups)){
  if(process.argv[2] && id!==process.argv[2])continue
  console.log(id)
  const {arch,src}=pair.Northern||pair.Southern
  let a=({'vertical-walls':-.12,'linear-edge-gallery':-.24,'room-within-volume':-.32,'flat-deep-plan-plate':-.24,'vertical-void-lobby':-.83,'linear-gallery-lobby':-.79,'compressed-sequential-lobby':-.62})[id]
  const all=Object.values(pair).flatMap(x=>id==="vertical-void-lobby"||id==="linear-gallery-lobby"?x.arch:x.arch.concat(x.src))
  await render(id+'-plan',all,3420,1260,0,Math.PI/2,'plan',[0,0,4.53])
  await render(id+'-axon',arch,1800,900,a,.57,'axon')
  await render(id+'-front',arch,1800,315,a,0,'front')
  const filter=({
   'vertical-walls':m=>/station-(8|12|13)-/.test(m.id),
   'vertical-void-lobby':m=>/^vertical-void-lobby\/stack-[1-4]\//.test(m.id),
   'compressed-sequential-lobby':m=>m.id.includes('/sequence-9/'),
   'linear-gallery-lobby':m=>/^linear-gallery-lobby\/gallery-[2-6]\//.test(m.id),
   'room-within-volume':m=>/bay-0-[0-6]\//.test(m.id),
   'linear-edge-gallery':m=>m.id.includes('/lower-0/side-17/'),
   'flat-deep-plan-plate':m=>+m.id.split('-').pop()<=4
  })[id]
  const subset=src.filter(filter)
  console.log(subset.length)
  assert(subset.length); await render(id+'-letters',subset,1020,417,id==='compressed-sequential-lobby'?-.76:a,id==='vertical-void-lobby'?.66:.39,'letters')
  const area=arch.concat(src)
  const [cx,cy]=({'vertical-walls':[519,134],'linear-edge-gallery':[600,50],'room-within-volume':[631,135],'flat-deep-plan-plate':[580,204],'vertical-void-lobby':[148,130],'linear-gallery-lobby':[279,198],'compressed-sequential-lobby':[223,178]})[id]
  const sc=id==='vertical-void-lobby'?24:14
  await render(id+'-detail',area,1551,579,0,Math.PI/2,'plan',[cx-775/sc,cy-289/sc,sc])
 }
}
main()
