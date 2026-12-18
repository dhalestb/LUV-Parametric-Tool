const fs=require('node:fs'),path=require('node:path');
const {out,read,meshes,prior,xy,bounds,r3}=require('./project.cjs');
const {slice}=require('../articulation-campus/drawings.cjs');
const {hit,oldStart,newStart,wall}=read(out,'Northern-measure').access.entrance;
const [x,y,z]=hit;
const source=meshes(prior,'Northern.glb').filter(e=>e.space==='Original gallery envelope');
const local=source.filter(e=>{const {lo,hi}=bounds(e.mesh);return lo[0]<x+14&&hi[0]>x-17&&lo[2]<z+21&&hi[2]>z-21;});
const u=newStart[0]-oldStart[0],v=newStart[2]-oldStart[2],norm=Math.hypot(u,v);
const project=([a,b,c])=>[((c-z)*u-(a-x)*v)/norm,1.185-b];
let elevation='';
for(const e of local.sort((a,b)=>Number(a.id===wall)-Number(b.id===wall))){
  const {positions:p,indices:ix}=e.mesh;
  const paths=[];
  for(let j=0;j<ix.length;j+=3){
    const tri=[0,1,2].map(k=>project(p.slice(ix[j+k]*3,ix[j+k]*3+3)).map(r3));
    paths.push('M'+tri.map(v=>v.join(' ')).join('L')+'Z');
  }
  elevation+='<path fill="'+(e.id===wall?'#c66442':e.material==='glass'?'#90bcbe':'#d2c9b6')+'" stroke="#66665d" stroke-width=".025" d="'+paths.join('')+'"/>';
}
const plan=slice(local,1,y,a=>[a[0]-x,a[2]-z]);
const a=xy(oldStart),b=xy(newStart);
fs.writeFileSync(path.join(out,'Entrance.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1240 740" width="1240">
<rect width="100%" height="100%" fill="#faf8ef"/><g font-family="Arial" fill="#203a3b">
<text x="50" y="58" font-size="18" letter-spacing="3">THE INTERFACE   /   NORTHERN GALLERY</text>
<text x="48" y="113" font-size="40">Entrance review</text>
<text x="1190" y="107" font-size="22" text-anchor="end" fill="#a14e32">DECISION PENDING   /   WALL INTACT</text>
<path stroke="#b7b4a7" d="M50 136H1190"/>
<text x="50" y="177" font-size="22">01   Plan at eye level</text><text x="650" y="177" font-size="22">02   Elevation along the approach</text>
<svg x="50" y="194" width="540" height="385" viewBox="-24 -17 48 34">
${plan}<path stroke="#c66442" stroke-width=".22" stroke-dasharray=".45 .26" d="M${a[0]-x} ${a[1]-z} L${b[0]-x} ${b[1]-z}"/>
<circle r=".65" fill="#c66442"/><circle r=".48" cx="${a[0]-x}" cy="${a[1]-z}" fill="#294947"/><circle r=".48" cx="${b[0]-x}" cy="${b[1]-z}" fill="#294947"/>
</svg>
<svg x="650" y="194" width="540" height="385" viewBox="-23 -31 46 33">${elevation}
<path stroke="#314c4c" stroke-width=".13" d="M-23 0H23"/><circle cy="${1.185-y}" r=".57" fill="#fff8df" stroke="#b34828" stroke-width=".19"/></svg>
<text x="50" y="617" font-size="19">Dashed line shows the prior approach. The marker identifies the first wall hit at X ${r3(x)}, Y ${r3(y)}, Z ${r3(z)} ft.</text>
<text x="50" y="654" font-size="19">The highlighted source face remains solid. The current interior tour starts beyond this wall.</text>
<text x="50" y="698" font-size="16" fill="#637c78">${wall}   /   retained gallery components only   /   world feet, Y up</text></g></svg>`);
