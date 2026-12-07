// Read topology from the saved solids. All Boolean work uses the saved precision origin.
const fs=require('node:fs'), path=require('node:path'), z=require('node:zlib'), crypto=require('node:crypto');
const root=path.join(__dirname,'../public'),base=path.join(root,'architectural-articulation');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const json=f=>JSON.parse(fs.readFileSync(f)),unzip=f=>JSON.parse(z.gunzipSync(fs.readFileSync(f)));
const index=json(path.join(base,'production-2a/v1/index.json')),height=json(path.join(base,'inherited-heights.json')),survey=json(path.join(base,'survey.json'));
function frame(k,s,bag){
 const own=v=>(bag.push(v),v),[x,y,z]=s.center,c=Math.cos(s.angle),h=Math.sin(s.angle),M=k.Manifold,C=k.CrossSection;
 const world=(u,v)=>[x+c*u-h*v,z+h*u+c*v];
 const rings=r=>r.length?own(new C(r.map(t=>t.map(p=>[p[0]-x,z-p[1]])),'EvenOdd')):own(C.union([]));
 const rect=(a,b,d,e)=>rings([[[a,b],[d,b],[d,e],[a,e]].map(([u,v])=>world(u,v))]);
 const inset=(p,n)=>own(p.offset(n,'Miter',2));
 const join=p=>own(C.union(p)),union=p=>own(M.union(p));
 const cut=(a,b)=>own(a.subtract(b)),clip=(a,b)=>own(a.intersect(b));
 const prism=(p,top,amount)=>own(own(own(p.extrude(amount)).rotate([-90,0,0])).translate([0,top-y,0]));
 const project=p=>own(own(p.rotate([90,0,0])).project());
 const contours=p=>p.toPolygons().map(t=>t.map(([a,b])=>[x+a,z-b]));
 const solid=m=>{const v=new k.Mesh({numProp:3,vertProperties:Float32Array.from(m.positions,(n,i)=>n-s.center[i%3]),triVerts:Uint32Array.from(m.indices),
 mergeFromVert:Uint32Array.from(m.mergeFromVert??[]),mergeToVert:Uint32Array.from(m.mergeToVert??[])});if(!m.mergeFromVert)v.merge();return own(new M(v));};
 const mesh=p=>{const m=p.getMesh(),v=m.vertProperties;return {positions:Array.from(v,(n,i)=>n+s.center[i%3]),indices:Array.from(m.triVerts),mergeFromVert:Array.from(m.mergeFromVert),mergeToVert:Array.from(m.mergeToVert)};};
 return {k,s,own,world,rings,rect,inset,join,union,cut,clip,prism,project,contours,solid,mesh};
}
function readStudy(s){const f=path.join(base,'production-2a/v1',s.file);if(digest(fs.readFileSync(f))!==s.sha256)throw Error('Production 2A fingerprint '+s.field);return unzip(f);}
function parent(s){const c=index.clusters.find(c=>c.id===s.parent),f=path.join(root,'approved-miami-clusters',c.id.slice(0,8)+'.json.gz');if(digest(fs.readFileSync(f))!==c.archiveHash)throw Error('Parent fingerprint');return unzip(f).design.architecture;}
function recovery(k){
 const c=survey.clusters[0],h=height.clusters.find(a=>a.id===c.id),a=c.regions.find(r=>r.id==='N018'),b=c.regions.find(r=>r.id==='N022'),upper=c.regions.find(r=>r.id==='N019');
 const s={parent:c.id,hash:c.hash,removedVolume:0,addedSolidVolume:0,errors:[],stairCount:0,id:'N018-recovery',field:'N018–N022',kind:'recovery',title:'North technology exchange',program:['Technology & software'],center:[(a.center[0]+b.center[0])/2,h.datum+.8,(a.center[2]+b.center[2])/2],angle:Math.atan2(a.center[2]-b.center[2],a.center[0]-b.center[0]),level:h.datum+.8,datum:h.datum,roof:h.datum+18.7,types:[...new Set([a.typology,b.typology,upper.typology])],traceSources:[...new Set([...a.sources,...b.sources,...upper.sources])],objectives:'Join two fragmented lower floor fields around a shared software project room and open the N019 upper plate to an overlook.',ledger:[],routeEnds:undefined,probes:[],stairs:[],sight:[],caps:[],reference:[],originalField:a};
 const bag=[],f=frame(k,s,bag);
 try{
 let scope=f.clip(f.rect(-21,-12,21,12),f.rings([h.polygon]));
 for(const other of index.studies.filter(v=>v.parent===c.id))scope=f.cut(scope,f.rings(readStudy(other).scope));
 const crop=f.prism(scope,h.datum-.5,61),bb=crop.boundingBox(),pieces=[],names=[],letters=new Set();
 for(const m of parent(s).components){const p=m.mesh.positions;let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;for(let i=0;i<p.length;i+=3){minX=Math.min(minX,p[i]);maxX=Math.max(maxX,p[i]);minZ=Math.min(minZ,p[i+2]);maxZ=Math.max(maxZ,p[i+2]);}
 if(minX>bb.max[0]+s.center[0]||maxX<bb.min[0]+s.center[0]||minZ>bb.max[2]+s.center[2]||maxZ<bb.min[2]+s.center[2])continue;
 const v=f.clip(f.solid(m.mesh),crop);if(!v.isEmpty()&&v.volume()>.001){pieces.push(v);names.push(m.id);for(const letter of m.sources??[])letters.add(letter);}}
 const retained=f.union(pieces),original=f.mesh(retained);s.retainedVolume=retained.volume();s.tracedArea=scope.area();s.letterCount=letters.size;s.localBounds={min:bb.min.map((n,i)=>n+s.center[i]),max:bb.max.map((n,i)=>n+s.center[i])};s.sourceCount=names.length;
 return {s,d:{version:1,parent:s.parent,parentGeometry:s.hash,precisionOrigin:s.center,scope:f.contours(scope),parts:[],original,sourceIds:names}};
 }finally{bag.reverse().forEach(p=>p.delete());}
}
module.exports={root,base,digest,json,unzip,index,height,survey,frame,readStudy,parent,recovery};
