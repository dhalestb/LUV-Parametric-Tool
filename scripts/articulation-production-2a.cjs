// Offline, bounded Boolean derivatives of the approved Miami assets. The
// archive is only opened for reading. All outputs belong to this version.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const {gunzipSync,gzipSync}=require('node:zlib');
const {assess,boundary}=require('./articulation-height-review.cjs');
const {inventory}=require('./articulation-spatial-inventory.cjs');
const {layout}=require('./articulation-interior-studies.cjs');
const root=path.join(__dirname,'..','public'),base=path.join(root,'architectural-articulation');
const out=path.join(base,'production-2a','v1');
const read=name=>JSON.parse(fs.readFileSync(path.join(base,name)));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const round=n=>Math.round(n*1000)/1000;
const outputs=new Map();
const write=(name,data)=>{const b=gzipSync(JSON.stringify(data),{level:7});outputs.set(name,b);return hash(b);};
function publishVersion(){
 if(fs.existsSync(out)){
   for(const [name,bytes] of outputs){
     const filename=path.join(out,name);
     if(!fs.existsSync(filename)||!bytes.equals(fs.readFileSync(filename)))throw Error('Version 1 is preserved. Publish a distinct version for a revised study: '+name);
   }return;
 }
 const parent=path.dirname(out);fs.mkdirSync(parent,{recursive:true});
 const stage=fs.mkdtempSync(path.join(parent,'.study-preparation-'));
 try{for(const [name,bytes] of outputs)fs.writeFileSync(path.join(stage,name),bytes);
   fs.renameSync(stage,out);
 }finally{if(fs.existsSync(stage)){for(const name of outputs.keys()){const file=path.join(stage,name);if(fs.existsSync(file))fs.unlinkSync(file);}fs.rmdirSync(stage);}}
}
const specs=[
 {id:'N001-forum',field:'N001',kind:'forum',title:'Innovation forum and N008 passage',program:['Technology & software','Shared gathering'],objectives:'Connect the stepped gathering edge to N008, preserve a two-storey forum and place the overlook stair on its flank.'},
 {id:'N072-studio',field:'N072',kind:'studio',title:'Waterfront design review studio',program:['Architecture, construction & real estate','Finance & fintech'],objectives:'Recover a previously unserved upper plate near the edge section. Separate the review room from a bookable client consultation room.'},
 {id:'S001-fabrication',field:'S001',kind:'shop',title:'High-bay fabrication and robotics',program:['Manufacturing & robotics'],objectives:'Keep the work cell free of columns. Separate the handling apron, equipment/service bay and personnel access.'},
 {id:'S015-suite',field:'S015',kind:'suite',title:'Controlled research suite',program:['Biotechnology & healthcare'],objectives:'Insert an upper research floor near the corner section. Create two compartments with a narrow controlled threshold and separate service access.'}
];
const match=(box,local)=>box[0]<=local.max[0]&&box[3]>=local.min[0]&&box[2]<=local.max[2]&&box[5]>=local.min[2];
function bounds(p){const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=0;i<p.length;i++){const j=i%3;b[j]=Math.min(b[j],p[i]);b[j+3]=Math.max(b[j+3],p[i]);}return b;}
function mesh(s,origin){
 const local=s.translate(origin.map(n=>-n)),m=local.getMesh(),p=[],t=[];
 local.delete();
 for(let i=0;i<m.vertProperties.length;i+=m.numProp)p.push(m.vertProperties[i]+origin[0],m.vertProperties[i+1]+origin[1],m.vertProperties[i+2]+origin[2]);
 for(const v of m.triVerts)t.push(v);
 return {positions:p,indices:t,mergeFromVert:Array.from(m.mergeFromVert),mergeToVert:Array.from(m.mergeToVert)};
}
function build(k,c,limits,components,boxes,scan,spec,register){
 const allocated=[],own=v=>(allocated.push(v),v),{Manifold:M,CrossSection:C}=k;
 try{
 const sourceIdsForField=new Set(c.regions.find(f=>f.id===spec.field).sources);
 const a=layout(k,c,limits,scan,spec,own,components.filter(p=>sourceIdsForField.has(p.id))),{prism,clip,sum,minus}=a;
 const clipVolume=prism(a.scope,limits.datum-.5,61),local=clipVolume.boundingBox();
 const cuts=own(M.union(a.cuts)), kept=[],before=[],sourceIds=[],letterIds=new Set();
 const sourceTypes=new Set(),removed=[],heightViolations=[],errors=[];
 const domain=limits.bands.map(b=>boundary(b.contours));

 // Apertures and section fragments are computed against each independently
 // imported closed component; later unions remove overlapping counts.
 for(let i=0;i<components.length;i++){
   if(!match(boxes[i],local))continue;
   const c=components[i],m=new k.Mesh({numProp:3,vertProperties:Float32Array.from(c.mesh.positions),triVerts:Uint32Array.from(c.mesh.indices)});
   m.merge();let s;
   try{s=own(new M(m));}catch(e){throw Error(spec.id+' unclosed source '+c.id+' '+e);}
   const src=own(s.intersect(clipVolume));
   if(src.isEmpty()||src.volume()<.0001)continue;
   sourceIds.push(c.id);sourceTypes.add(c.id.startsWith('boundary-')?'flat-deep-plan-plate':c.id.split('/')[0]);for(const l of c.sources)letterIds.add(l);
   before.push(src);
   const rest=own(src.subtract(cuts));if(!rest.isEmpty())kept.push(rest);
   const diff=src.volume()-(rest.isEmpty()?0:rest.volume());if(diff>.01)removed.push([c.id,round(diff)]);
 }
 const original=own(M.union(before)), retained=own(M.union(kept)),built=own(M.union([retained,...a.parts.map(p=>p.body)]));
 for(const [name,v] of [['original',original],['developed',built]])if(v.status()!=='NoError')throw Error(spec.id+' '+name+' '+v.status());
 const savedOriginal=mesh(original,a.center);
 const reopenedMesh=new k.Mesh({numProp:3,vertProperties:Float32Array.from(savedOriginal.positions,(v,i)=>v-a.center[i%3]),triVerts:Uint32Array.from(savedOriginal.indices),mergeFromVert:Uint32Array.from(savedOriginal.mergeFromVert),mergeToVert:Uint32Array.from(savedOriginal.mergeToVert)});
 const reopenedOriginal=own(own(new M(reopenedMesh)).translate(a.center));
 const probes=a.probes.map(p=>{
   const support=prism(p.profile,p.base-.035,.025);
   const unsupported=own(support.subtract(built)).volume();
   const vol=prism(p.profile,p.base+.015,p.height-.03),prior=own(reopenedOriginal.intersect(vol)),after=own(built.intersect(vol));
   return {id:p.id,unsupported:round(unsupported),width:p.width,height:round(p.height),length:round(p.length),volume:round(vol.volume()),beforeObstruction:round(prior.volume()),afterObstruction:round(after.volume()),route:!!p.route,points:p.profile.toPolygons().map(r=>r.map(([x,z])=>[x,-z]))};
 });
 const stairs=a.walk.map(p=>{
   const space=prism(p.profile,p.top+.01,7.5),support=prism(p.profile,p.top-.04,.03);
   return {id:p.id,top:round(p.top),width:round(p.profile.area()/.94),blocked:round(own(built.intersect(space)).volume()),unsupported:round(own(support.subtract(built)).volume())};
 });
 const views=[['central axis',a.local(-7,2,a.level+5),a.local(7,2,a.level+5)],['across service screen',a.local(-6,5,a.level+5),a.local(8,5,a.level+5)]];
 if(spec.kind==='forum')views.push(['overlook to forum',a.local(0,14,a.level+17),a.local(0,-4,a.level+5)]);
 const sight=views.map(([label,start,end])=>({label,length:round(Math.hypot(...end.map((v,i)=>v-start[i]))),original:original.rayCast(start,end).length===0,developed:built.rayCast(start,end).length===0}));
 const floorsByElevation=Map.groupBy(a.floors,f=>round(f.top));
 const ledger=[], sections=[...floorsByElevation].sort((l,r)=>l[0]-r[0]);
 for(const [top,fs] of sections){
   const all=sum(fs.map(f=>f.profile));
   // Project every solid which intersects the full 7.5-ft clear-head prism.
   // Its planar shadow is withheld, including partial-height obstructions.
   const intrusions=own(built.intersect(prism(all,top+.025,7.5-.025)));
   const occupiedProjection=own(own(intrusions.rotate([90,0,0])).project());
   const free=minus(all,occupiedProjection);
   const areaOf=role=>{const subset=fs.filter(f=>f.role===role);return subset.length?clip(free,sum(subset.map(f=>f.profile))).area():0;};
   const seen=new Set(), squares=[];
   for(const r of c.regions)if(Math.abs(r.center[1]-top)<1.1)for(const [gx,gz] of r.cells){
     const key=gx+','+gz;if(seen.has(key))continue;seen.add(key);
     const x=gx*5,z=gz*5;if(x<local.min[0]-3||x>local.max[0]+3||z<local.min[2]-3||z>local.max[2]+3)continue;
     squares.push(a.cs([[[x-2.5,z-2.5],[x+2.5,z-2.5],[x+2.5,z+2.5],[x-2.5,z+2.5]]]));
   }
   const overlay=squares.length?clip(all,sum(squares)).area():0;
   const roofed=clip(all,a.plan).area(),outside=all.area()-roofed;
   const parentZUp=own(original.rotate([90,0,0]));
   const bearing=sum([.05,.3,.65].map(d=>own(parentZUp.slice(top-d))));
   const originalObstacles=own(original.intersect(prism(all,top+.025,7.5-.025)));
   const shadow=own(own(originalObstacles.rotate([90,0,0])).project());
   const priorClear=minus(clip(all,bearing),shadow).area();
   ledger.push({top,priorClear:round(priorClear),roofed:round(roofed),outside:round(outside),gross:round(all.area()),reconstructed:round(overlay),added:round(all.area()-overlay),net:round(areaOf('floor')),circulation:round(areaOf('circulation')),service:round(areaOf('services')),clear:round(free.area()),withheld:round(all.area()-free.area()),rings:all.toPolygons().map(r=>r.map(([x,z])=>[x,-z]))});
 }
 const parts=a.parts.map(({id,role,storey,body})=>({id,role,storey,...mesh(body,a.center)}));
 const caps=limits.bands.map((b,j)=>{let max=null,violations=0;
   for(const p of parts){const t=assess(p,domain[j],b.cap,limits.datum);violations+=t.highFaces;if(t.max!=null)max=Math.max(max??-Infinity,t.max);}
   if(violations)heightViolations.push(b.role);
   return {role:b.role,cap:b.cap,max:max===null?null:round(max),violations};});
 if(heightViolations.length)throw Error(spec.id+' height violations '+heightViolations);
 for(const p of probes)if(p.afterObstruction>.02||p.unsupported>.02)errors.push(p.id+' intersects '+p.afterObstruction+' ft³; unsupported '+p.unsupported+' ft³');
 for(const t of stairs)if(t.blocked>.02||t.unsupported>.02)errors.push(t.id+' obstruction or missing bearing');
 const metrics={tracedArea:round(a.tracedArea),traceSources:a.field.sources,stairs,sight,parent:c.id,hash:c.hash,datum:limits.datum,sourceCount:sourceIds.length,letterCount:letterIds.size,types:[...sourceTypes],caps,ledger,probes,
   removedVolume:round(original.volume()-retained.volume()),retainedVolume:round(retained.volume()),addedSolidVolume:round(built.volume()-retained.volume()),
   stairCount:a.parts.filter(p=>p.role==='stair').length,roof:round(a.roof),level:round(a.level),routeEnds:a.routeEnds,errors,
   reference:register.forms.filter(f=>sourceTypes.has(f.typology)).map(f=>({name:f.name,form:f.formId,scores:f.scores.map(s=>s.recordedScore)})),
   originalField:{id:a.field.id,area:a.field.area,center:a.field.center,head:a.field.minHead,sight:a.field.meanSight},
   center:a.center,angle:a.angle,localBounds:local,...spec};
 if(errors.length)throw Error(spec.id+' '+JSON.stringify({errors,stairs:stairs.filter(t=>t.blocked||t.unsupported)}));
 const file=spec.id+'.json.gz';
 const sha256=write(file,{version:1,parent:c.id,parentGeometry:c.hash,coordinateSystem:'original saved Y-up feet',precisionOrigin:a.center,scope:a.scope.toPolygons().map(r=>r.map(([x,z])=>[x,-z])),original:savedOriginal,retained:mesh(retained,a.center),parts,sourceIds,letterIds:[...letterIds],componentSubtractions:removed,metrics});
 return {...metrics,file,sha256};
 }finally{allocated.reverse().forEach(o=>o.delete());}
}
async function run(){
 const k=await require('manifold-3d/manifold.js').default();k.setup();
 const surveys=read('survey.json').clusters, heights=read('inherited-heights.json').clusters, register=read('descriptor-register.json');
 const clusters=[],studies=[];
 for(const c of surveys){
 const h=heights.find(v=>v.id===c.id),raw=fs.readFileSync(path.join(root,'approved-miami-clusters',c.id.slice(0,8)+'.json.gz'));
 if(hash(raw)!==h.archiveSha256)throw Error('Archive checksum mismatch');
 const b=JSON.parse(gunzipSync(raw)),a=b.design.architecture;
 if(a.geometryHash!==c.hash||h.geometryHash!==c.hash||b.orientation.id!==c.id||h.zoneId!==c.zoneId)throw Error('Parent identity mismatch');
 const boxes=a.components.map(c=>bounds(c.mesh.positions)), scan=inventory(a.components,c,h);
 const id=c.id.slice(0,8),file=id+'-inventory.json.gz',sha256=write(file,scan);
 clusters.push({id:c.id,name:c.name,hash:c.hash,archiveHash:h.archiveSha256,file,sha256,columns:scan.columns,uncertain:scan.uncertain,counts:scan.counts,classes:scan.classes,
 sheltered:c.regions.filter(r=>r.covered).reduce((s,r)=>s+r.area,0),terrace:c.regions.filter(r=>!r.covered).reduce((s,r)=>s+r.area,0),priorFields:c.regions.length,exclusions:c.stats});
 for(const spec of specs.filter(s=>s.field[0]===c.name[0])){
    const study=build(k,c,h,a.components,boxes,scan,spec,register);studies.push(study);
    console.log(spec.id,'source components',study.sourceCount,'removed',study.removedVolume,'probes',study.probes.map(p=>[p.beforeObstruction,p.afterObstruction]),'caps',study.caps,'levels',study.ledger.map(l=>[l.top,l.gross,l.net]),'RSS MiB',Math.round(process.memoryUsage().rss/1048576));
 }
 }
 outputs.set('index.json',Buffer.from(JSON.stringify({version:1,checkpoint:'61254ef23d4a6206d166c61dd746237dba954ed9',clusters,studies})));
 publishVersion();
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
