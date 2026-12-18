// Four bounded design interventions. Units are feet. Local u follows the
// originating field; coordinates are transformed into the saved site frame.
function layout(k, c, limits, scan, spec, own, sources) {
  const {Manifold:M,CrossSection:C}=k;
  const cs=rings=>own(new C(rings.map(r=>r.map(([x,z])=>[x,-z])),'EvenOdd'));
  const parcel=cs([limits.polygon]);
  const field=c.regions.find(f=>f.id===spec.field);
  const {kind}=spec, forum=kind==='forum', shop=kind==='shop', studio=kind==='studio';
  let [x,,z]=field.center;
  let level=limits.datum+(forum||shop?1:studio?10:12);
  if(!forum&&!shop){
    // Prefer an interior candidate with evidence of overhead construction and
    // missing or obstructed floor, within the catchment of the assignment cut.
    const domain=require('./articulation-height-review.cjs').boundary([limits.polygon]);
    const rad=field.angle*Math.PI/180;
    const fits=(a,b)=>[-17.5,17.5].every(u=>[-13.5,18.5].every(v=>domain.inside(a+u*Math.cos(rad)-v*Math.sin(rad),b+u*Math.sin(rad)+v*Math.cos(rad))));
    const options=scan.rows.filter(([a,y,b,s])=>y===10&&[2,3,1].includes(s)&&Math.hypot(a-x,b-z)<=42&&(!studio||fits(a,b)))
      .sort((a,b)=>score(b)-score(a));
    function score([a,,b,s,band]){const d=Math.hypot(a-x,b-z);return (studio?Math.min(18,(a-x+24)*.75):0)+(s===2?9:s===3?7:0)-Math.abs(d-23)*.5;}
    if(!options.length)throw Error('No witnessed recovery near '+field.id);
    x=options[0][0];z=options[0][2];
  }
  const areaCells=field.cells.map(([a,b])=>[a*5-x,b*5-z]).filter(([a,b])=>Math.hypot(a,b)<55);
  const sums=areaCells.reduce(([xx,zz,xz],[a,b])=>[xx+a*a,zz+b*b,xz+a*b],[0,0,0]);
  const angle=forum||shop?Math.atan2(2*sums[2],sums[0]-sums[1])/2:field.angle*Math.PI/180;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const xy=(u,v)=>[x+u*cos-v*sin,z+u*sin+v*cos];
  const local=(u,v,y)=>{const [wx,wz]=xy(u,v);return [wx,y,wz];};
  const shape=points=>cs([points.map(([u,v])=>xy(u,v))]);
  const box=(a,b,d,e)=>shape([[a,b],[d,b],[d,e],[a,e]]);
  const clip=(a,b)=>own(a.intersect(b)),minus=(a,b)=>own(a.subtract(b));
  const sum=a=>own(C.union(a));
  const expand=(a,n)=>own(a.offset(n,'Miter',2));
  const prism=(s,y,h)=>own(own(own(s.extrude(h)).rotate([-90,0,0])).translate([0,y,0]));
  const length=forum?66:shop?76:studio?32:34,width=forum?33:shop?43:studio?24:26;
  const L=length/2,W=width/2;
  const core=clip(shape([[-L,-W+4],[-L+7,-W],[L-9,-W],[L,-W+7],[L,W-4],[L-6,W],[-L+4,W],[-L,W-5]]),expand(parcel,-.15));
  // Project the actual archived gallery floor, plate or seating terraces.
  // Only a connected portion of that profile can extend the occupied bay.
  const sourceSection=sum(sources.map(c=>{
    const m=new k.Mesh({numProp:3,vertProperties:Float32Array.from(c.mesh.positions),triVerts:Uint32Array.from(c.mesh.indices)});
    m.merge();const body=own(new M(m));return own(own(body.rotate([90,0,0])).project());
  }));
  const wing=forum?shape([[-L+5,-W+4],[-L+7,-W-6],[-4,-W-12],[L-10,-W-4],[L-7,-W+4]]):
    shop?shape([[-L+4,-W+4],[-L+8,-W-8],[L/4,-W-6],[L-4,-W+2],[L-8,-W+5]]):
    studio?box(-L+5,-W-5,L-4,-W+3):shape([[-L+5,-W+4],[-L+4,-W-6],[L/3,-W-3],[L-4,-W+4]]);
  const extensions=sum([core,clip(clip(sourceSection,wing),expand(parcel,-.16))]);
  const plan=extensions.decompose().map(own).reduce((a,b)=>a.area()>b.area()?a:b);
  const tracedArea=plan.area()-core.area();
  if(plan.area()<.65*length*width)throw Error('Insufficient footprint '+spec.id);
  const bandCaps=limits.bands.filter(b=>clip(plan,cs(b.contours)).area()>.001).map(b=>b.cap);
  const clear=Math.min(forum?27:shop?26:studio?12:10,Math.min(...bandCaps)+limits.datum-level-1.15);
  if(clear<7.6)throw Error('Insufficient room height '+spec.id+' '+clear);
  const roof=level+clear,parts=[],floors=[],probes=[],cuts=[],walk=[];
  function part(id,role,body,storey=0){if(!body.isEmpty())parts.push({id,role,body,storey});}
  function slab(id,role,profile,top,depth,storey=0){
    part(id,role,prism(profile,top-depth,depth),storey);floors.push({id,role,profile,top});
  }
  const street=clip(expand(plan,2.5),parcel);
  cuts.push(prism(plan,level-.75,clear+1.55));
  const skin=minus(plan,expand(plan,-.5));
  const entry=box(-L-4,-4,-L+5,4),exit=box(L-5,-4,L+4,4);
  const apron=box(-L-5,-7,-L+6,7), service=box(-L+4,-W+1,-L+15,-W+8);
  const wall=prism(skin,level,clear),doors=[prism(entry,level-.01,shop?15:8.25),prism(exit,level-.01,8.25)];
  if(shop)doors.push(prism(apron,level-.01,15));
  const sourcePocket=expand(plan,3);
  const cutDoor=p=>clip(clip(p,parcel),sourcePocket);
  cuts.push(prism(cutDoor(shop?apron:entry),level-.7,shop?16:9),prism(cutDoor(exit),level-.7,9));
  let route,routeEnds,loading;
  if(shop){
    loading=clip(box(-L-16,-6,-L+6,6),expand(parcel,-.16));
    slab('separate receiving apron','circulation',minus(loading,plan),level,.68);
    cuts.push(prism(loading,level-.7,16.1));
    probes.push({id:'loading throat to high bay',profile:box(-L-12,-5,-L+5,5),base:level,width:10,height:14,length:17,route:true});
  }
  if(forum){
    const end=c.regions.find(f=>f.id==='N008').center;
    const dx=end[0]-x,dz=end[2]-z,dist=Math.hypot(dx,dz),px=-dz/dist,pz=dx/dist;
    routeEnds=[[x,z],[end[0],end[2]]];
    const ribbon=half=>cs([[[x+px*half,z+pz*half],[end[0]+px*half,end[2]+pz*half],[end[0]-px*half,end[2]-pz*half],[x-px*half,z-pz*half]]]);
    route=ribbon(4);
    if(minus(route,parcel).area()>.005)throw Error('Forum link leaves parcel');
    const tunnel=prism(route,level-.85,10.1);cuts.push(tunnel);doors.push(tunnel);
    slab('N008 connector and landing','circulation',minus(route,plan),level,.8);
    // A short tapered landing meets the measured N008 level at the far end.
    const ex=end[0],ez=end[2],nx=dx/dist,nz=dz/dist;
    const landing=cs([[[ex+px*4,ez+pz*4],[ex+nx*4+px*4,ez+nz*4+pz*4],[ex+nx*4-px*4,ez+nz*4-pz*4],[ex-px*4,ez-pz*4]]]);
    const wedge=own(prism(landing,level-.55,.55).warp(v=>{v[1]-=(level-end[1])*((v[0]-ex)*nx+(v[2]-ez)*nz)/4;}));
    part('transition to original N008 floor','circulation',wedge);
    cuts.push(prism(landing,end[1]-.6,9.6));
    route=sum([route,landing]); // target landing is outside the level-area ledger
    probes.push({id:'N001 to N008 continuous passage',profile:ribbon(3),base:level,width:6,height:8,length:dist,route:true});
  }
  part('perimeter with entry and exit reveals','envelope',own(wall.subtract(own(M.union(doors)))));
  const deck=clip(plan,expand(parcel,-.16));
  const passage=clip(deck,box(-L,-3.1,L,3.1));
  const services=clip(deck,service);
  const routeFloor=route?sum([passage,clip(route,deck)]):passage;
  slab('public and handling aisle','circulation',routeFloor,level,.68);
  slab('service and vertical distribution','services',minus(services,routeFloor),level,.68);
  const programFloor=minus(minus(deck,routeFloor),services);
  if(studio){
    const meeting=clip(programFloor,box(L*.38,-W-6,L+1,W+1));
    slab('design review studio','floor',minus(programFloor,meeting),level,.68);
    slab('private fintech consultation room','floor',meeting,level,.68);
  }else slab('occupied floor','floor',programFloor,level,.68);
  const light=clip(plan,box(-L+9,-2,L-10,1));
  part('roof around clerestory','roof',prism(minus(plan,light),roof,.72),2);
  part('glazed roof strip','glazing',prism(light,roof+.45,.22),2);
  for(const u of [-L+8,0,L-8])for(const v of [-W+1.2,W-1.2])
    part('edge pier '+u+' / '+v,'structure',prism(clip(plan,box(u-.55,v-.55,u+.55,v+.55)),level,clear));
  for(const u of [-L+8,L-8])part('roof girder '+u,'structure',prism(clip(plan,box(u-.5,-W,u+.5,W)),roof-.65,.65),2);
  const serviceSide=clip(plan,box(-L+4,-W+7.7,-L+15,-W+8.2));
  part('service partition with access','partitions',prism(minus(serviceSide,box(-L+8,-W+6,-L+12,-W+9)),level,Math.min(9,clear)));
  const returnWall=clip(services,box(-L+14.5,-W,-L+15,-W+8));
  part('service return','partitions',prism(returnWall,level,Math.min(9,clear)));
  if(!forum){
    part('open door leaf at personnel threshold','partitions',prism(clip(plan,box(L-4,3.75,L-.45,3.97)),level,8));
  }
  if(forum){
    const upper=12,steps=20, tread=1;
    const gallery=clip(plan,box(-L+2,W-7,L-2,W-.6));
    const landing=clip(plan,box(-L+7+steps*tread,W-11,-L+12+steps*tread,W-6));
    slab('overlook gallery','floor',gallery,level+upper,.7,1);
    slab('upper stair landing','circulation',minus(landing,gallery),level+upper,.7,1);
    for(let i=0;i<steps;i++){
      const u=-L+7+i*tread;
      walk.push({id:'forum tread '+(i+1),profile:box(u+.03,W-10.7,u+tread-.03,W-7.3),top:level+upper*(i+1)/steps});
      part('forum stair '+(i+1),'stair',prism(box(u,W-11,u+tread,W-7),level,upper*(i+1)/steps),1);
    }
    // Short rails end at the upper landing, leaving its connection open.
    part('gallery guard','envelope',prism(clip(gallery,box(-L+2,W-7,-L+7+steps*tread,W-6.75)),level+upper,3.5),1);
  }
  if(!forum&&!shop){
    const divide=studio?L*.38:0;
    part('open internal door leaf','partitions',prism(clip(plan,box(divide,2.1,divide+3.7,2.3)),level,7.9));
    for(const [lo,hi] of [[-W,-2.1],[2.1,W]])
      part(studio?'review screen':'controlled suite partition','partitions',prism(clip(plan,box(divide-.25,lo,divide+.25,hi)),level,clear));
    const reach=level-limits.datum-.8;
    const steps=Math.ceil(reach/.64),tread=.99,first=-steps*tread/2;
    // Ground access along the outer flank, with an independent upper doorway.
    const strip=clip(box(first-3,W-.6,first+steps*tread+4,W+4.6),parcel);
    const sideDoor=box(first+steps*tread,W-2,first+steps*tread+4,W+4.6);
    cuts.push(prism(strip,limits.datum+.05,reach+8.9),prism(sideDoor,level-.02,8.3));
    parts[0].body=own(parts[0].body.subtract(prism(sideDoor,level-.02,8.3)));
    slab('arrival landing','circulation',clip(strip,box(first-3,W-.6,first,W+4.6)),limits.datum+.8,.5);
    for(let i=0;i<steps;i++){
      const u=first+i*tread;
      walk.push({id:'access tread '+(i+1),profile:box(u+.03,W+.45,u+tread-.03,W+4),top:limits.datum+.8+reach*(i+1)/steps});
      part('access stair '+(i+1),'stair',prism(clip(strip,box(u,W-.6,u+tread,W+4.6)),limits.datum+.8,reach*(i+1)/steps));
    }
    slab('suite threshold','circulation',minus(clip(strip,sideDoor),plan),level,.65);
  }
  if(!forum&&!shop)for(const u of [-L+7,L-7])for(const v of [-W+2,W-2]){
    part('lower bearing pier '+u+' / '+v,'structure',prism(clip(plan,box(u-.7,v-.7,u+.7,v+.7)),limits.datum,level-.55-limits.datum));
  }
  const probe=forum?box(-15,-5,15,3):shop?box(-19,-8,19,8):box(-L+4,1,-1,W-3);
  probes.push({id:forum?'forum gathering volume':shop?'robotics work cell':'occupied suite',profile:probe,base:level,width:forum?8:shop?16:W-4,height:Math.min(clear-.8,forum?22:shop?24:8),length:forum?30:shop?38:L-5});
  if(!forum)probes.push({id:'interior circulation aisle',profile:box(-L+1,-1.8,L-1,1.8),base:level,width:3.6,height:7.5,length:length-2,route:true});
  const scope=clip(sum([street,...(route?[expand(route,1.25)]:[]),...(loading?[expand(loading,.7)]:[]),...(!forum&&!shop?[box(-L,W-1,L,W+5.5)]:[])]),parcel);
  if(!forum&&!shop)for(const p of parts){
    if(p.storey===0&&p.role!=='stair'&&!p.id.startsWith('lower bearing')&&p.id!=='arrival landing')p.storey=1;
  }
  return {spec,field,tracedArea,level,roof,center:[x,level,z],angle,plan,scope,parts,floors,probes,cuts,walk,routeEnds,clear,prism,cs,clip,sum,minus,local};
}
module.exports={layout};
