// Stream packed screen vertices, depth and face indices. Perspective uses reciprocal depth.
const fs=require('node:fs'), [W,H,n,min,perspective,reverse]=process.argv.slice(2).map(Number);
const buf=fs.readFileSync(0), xy=new Float64Array(buf.buffer,buf.byteOffset,2*n),
 z=new Float64Array(buf.buffer,buf.byteOffset+16*n,n), t=new Int32Array(buf.buffer,buf.byteOffset+24*n,(buf.length-24*n)/4);
const depth=new Float64Array(W*H).fill(reverse?-1e9:1e18), faces=new Int32Array(W*H).fill(-1);
for(let i=0;i<t.length;i+=3){
 const a=t[i],b=t[i+1],c=t[i+2],x=xy[a*2],y=xy[a*2+1],u=xy[b*2],v=xy[b*2+1],s=xy[c*2],r=xy[c*2+1];
 const det=(v-r)*(x-s)+(s-u)*(y-r);
 if(Math.abs(det)<1e-12)continue;
 const l=Math.max(0,Math.floor(Math.min(x,u,s))),h=Math.min(W,Math.ceil(Math.max(x,u,s)));
 if(h<=l)continue;
 const end=Math.min(H,Math.ceil(Math.max(y,v,r)));
 for(let j=Math.max(0,Math.floor(Math.min(y,v,r)));j<end;j++)for(let k=l;k<h;k++){
  const f=((v-r)*(k+.5-s)+(s-u)*(j+.5-r))/det,g=((r-y)*(k+.5-s)+(x-s)*(j+.5-r))/det;
  if(f< -1e-9||g< -1e-9||f+g>1.000000001)continue;
  const d=perspective?1/(f/z[a]+g/z[b]+(1-f-g)/z[c]):f*z[a]+g*z[b]+(1-f-g)*z[c],p=j*W+k;
  if(d>=min&&(reverse?d>depth[p]:d<depth[p])){depth[p]=d;faces[p]=i/3}
 }
}
for(const v of [depth,faces])process.stdout.write(Buffer.from(v.buffer));
