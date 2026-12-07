// The two objectives are compared on the same saved crop. Targets are in feet.
function design(f,d,base,retained,observed,objective,feedback,originalPiers){
 const {s,rect,clip,cut,join,union,prism,project,inset,own}=f,scope=f.rings(d.scope),ground=s.datum+.8;
 const top=s.level,isStudio=s.kind==='studio',isSuite=s.kind==='suite',shop=s.kind==='shop',forum=s.kind==='forum';
 const sightlineStudy=objective==='sightlines',open=objective!=='occupation',parts=base.map(p=>({...p})),notes=[],checks=[],voids=[],walks=[];
 let keep=retained;
 const confined=p=>clip(p,scope);
 function erase(p,y,h,{source=true,filter=()=>true,protect}={}){
   const tool=prism(confined(p),y,h);
   if(source)keep=cut(keep,protect?cut(tool,protect):tool);
   for(const v of parts)if(v.base!=null&&filter(v))v.body=cut(v.body,tool);
 }
 function add(id,role,p,y,h,storey){const body=prism(confined(p),y,h);if(!body.isEmpty())parts.push({id,role,storey,body});}
 function slab(id,role,p,y,storey){add(id,role,p,y-.55,.55,storey);}
 function shell(id,plan,y,h,doors){let wall=cut(plan,inset(plan,-.38));for(const p of doors)wall=cut(wall,p);add(id,'envelope',wall,y,h,0);}
 function probe(id,prof,y,h,route=false){checks.push({id,profile:confined(prof),y,h,route});}
 function stairs(u,v,n,tread,width,lo,hi){
   for(let i=0;i<n;i++){const a=u+i*tread,level=lo+(hi-lo)*(i+1)/n;
     const p=rect(a,v,a+tread,v+width);add('Interior stair tread '+(i+1),'stair',p,lo-.04,level-lo+.04,1);
     walks.push({profile:confined(rect(a+.04,v+.1,a+tread-.04,v+width-.1)),top:level});
   }
   probe('Foot approach',rect(u-2.5,v+.2,u-.05,v+width-.2),lo,7.5,true);
   probe('Upper landing',rect(u+n*tread+.04,v+.15,u+n*tread+2.2,v+width-.15),hi,7.5,true);
 }
 function guard(id,p,y){add(id,'envelope',p,y,3.25,1);}
 const floorParts=parts.filter(p=>['floor','circulation','services'].includes(p.role)&&!p.id.includes('landing')&&Math.abs(p.body.boundingBox().max[1]+s.center[1]-top)<.12);
 const deck=floorParts.length?join(floorParts.map(p=>project(p.body))):inset(scope,-.7);
 let target,upperY;
 if(isStudio||isSuite){
   // Use the measured deficit to size the floor opening. A feedback pass widens
   // the opening when the first attempt leaves the verified double-height field small.
   const goal=isStudio?observed.original.doubleArea:observationGoal(deck.area());
   const deficit=Math.max(0,goal-observed.baseline.doubleArea);
   const span=Math.min(isStudio?16:13,Math.max(6,Math.sqrt(deficit*.48)));
   const extra=feedback?(feedback.doubleArea<goal?1.8:.65):0;
   const width=Math.min(isStudio?19:14,span*(open?1.10:.68)+extra);
   const v0=isStudio?-6:-5.4,v1=isStudio?6:5.4,u0=isStudio?-13.4:-15;
   target=clip(inset(deck,-1),rect(u0,v0,u0+width,v1));
   const plan=inset(deck,-.22),baseClear=top-ground-.55;
   // Keep named original bearings outside the atrium and travel strips. Narrow
   // cuts for doors and stairs remain independently checked.
   let protectedPiers;
   if(isStudio&&originalPiers.length){
     const usable=originalPiers.map(p=>clip(p,prism(cut(plan,inset(plan,-2.9)),ground,baseClear)));
     protectedPiers=union(usable);
   }
   erase(plan,ground-.56,top-ground-.03,{filter:()=>false,protect:protectedPiers});
   const upperCutFilter=v=>['floor','circulation','services','structure','partitions'].includes(v.role)&&!v.id.includes('stair')&&!v.id.includes('threshold');
   erase(target,ground+.01,s.roof-ground-.10,{filter:upperCutFilter});
   const lowerGate=rect(-14,7,-2,21),front=rect(-23,-3,-10,3);
   const arrivals=[lowerGate,front];
   if(sightlineStudy&&feedback.sight<observed.original.sight){
     // Use two opposing public bays as open loggias. The private positive-u
     // consultation room and its upper screens lie outside both openings.
     arrivals.push(rect(-15,-18,4,-7),rect(-15,8,4,18));
     for(const edge of [rect(-22,-23,4,-8),rect(-23,8,4,22)])erase(edge,ground+3.65,s.roof-ground-4.65,{filter:v=>v.role==='envelope'});
     notes.push('The preceding option lost same-floor visual exposure. Open two opposing public bays below and above the overlook, retaining the opaque fintech end and its controlled entry.');
   }
   shell(isStudio?'Studio perimeter and ground entry':'Controlled reception perimeter',plan,ground,baseClear,arrivals);
   const aisle=clip(plan,rect(-30,5.9,30,9.4)),lobby=clip(plan,rect(-25,-20,0,20));
   slab(isStudio?'Design review and materials library':'Controlled reception and preparation','floor',cut(lobby,aisle),ground,0);
   slab(isStudio?'Digital modelling workspace':'Research support and services','floor',cut(cut(plan,lobby),aisle),ground,0);
   slab('Ground access aisle','circulation',aisle,ground,0);
   // Connect the ground arrival landing with an actual supported approach.
   const entry=confined(rect(-16,7,-2,isStudio?15.4:16.4));
   erase(entry,ground+.03,7.62,{filter:p=>p.id.startsWith('lower bearing')});
   slab('Reception to access-stair landing','circulation',entry,ground,0);
   if(isStudio){
     // Keep the opaque consultation partition at the positive-u end. Open
     // the studio side toward the perimeter on the same floor.
     erase(rect(-13,-16,3,-9),top+3.15,4.5,{filter:p=>p.role==='envelope'||p.id.startsWith('edge pier')});
   }else{
     add('Controlled preparation screen','partitions',clip(plan,rect(2.7,-12,3.05,2.1)),ground,baseClear,0);
   }
   const lip=clip(deck,cut(inset(target,.25),target));guard('Atrium overlook parapet',lip,top);
   const air=inset(target,-.45);
   probe(isStudio?'Waterfront two-storey void':'Reception atrium in open stack',air,ground,Math.min(s.roof-ground-.25,17.2));
   voids.push({id:'Selective atrium',profile:air,y:ground,h:s.roof-ground-.3});
   probe('Lower reception route',clip(plan,rect(-8,6.3,2,8.8)),ground,7.5,true);
   upperY=top;notes.push('Ground reception and working floor under the inherited upper slab. Cut '+width.toFixed(2)+' ft along the public bay; keep the private upper compartment and access stair.','The opening width responds to the shortfall in measured double-height area. Source edges define the outer deck.');
 }else if(shop){
   const loss=Math.max(0,observed.original.dominant-observed.baseline.dominant);
   const edge=open?Math.min(7.1,4.8+loss/1000):9.1;
   upperY=top+12;const edgeLine=21-edge;
   target=clip(inset(deck,-.65),rect(-13,edgeLine,33,21));
   const route=rect(-33,15.2,-9,18.6);
   erase(route,top+.01,20.1,{filter:p=>p.role==='structure'||p.role==='partitions'});
   slab('Linear gallery control and observation band','floor',target,upperY,1);
   slab('Gallery stair landing','circulation',rect(-13,15.1,-9,18.7),upperY,1);
   stairs(-33,15.2,20,1,3.4,top,upperY);
   guard('Observation edge',clip(target,rect(-9,edgeLine,32,edgeLine+.27)),upperY);
   const amount=(open?26:16)+(feedback&&feedback.dominant<observed.baseline.dominant?5:0);
   erase(rect(-amount,-26,amount,-18),top+1,9,{filter:p=>p.role==='envelope'||p.id.startsWith('service ')&&p.role==='partitions'});
   if(open){erase(rect(-23,-21,21,-10.5),top+.05,9,{filter:p=>p.role==='partitions'});}
   if(feedback&&feedback.dominant<observed.baseline.dominant){
     // Concentrate the service enclosure against its existing exterior bay.
     erase(rect(-35,-22,-22,-12),top-.01,9.06,{source:false,filter:p=>p.id.startsWith('service ')&&p.role==='partitions'});
     add('Receiving equipment screen','partitions',rect(-34,-20,-29,-19.65),top,8,0);
     for(const [a,b] of [[-25,-6],[6,25]])erase(rect(a,19.8,b,23),top-.02,10.2,{source:false,filter:p=>p.role==='envelope'});
   }
   probe('Observation floor clear strip',clip(target,rect(-7,16,20,18.7)),upperY,7.5,true);
   notes.push('Keep the robotics cell and loading throat clear. The measured loss of dominant floor area controls gallery depth and length of openings along the opposite wall.','Upper control and observation spaces follow the Linear Edge floor direction. An internal twenty-tread stair reaches the edge band.');
 }else if(forum){
   upperY=top+12;const width=(open?5:8)+(feedback&&feedback.doubleArea<observed.baseline.doubleArea?-.7:0);
   const east=clip(inset(deck,-.65),rect(31-width,-13.7,32.3,11));
   const north=clip(inset(deck,-.65),rect(open?12:4,-15.5,31,-10.5));
   target=join([east,north]);slab('Perimeter technology breakout and overlook','floor',target,upperY,1);
   guard('Forum gallery return guard',clip(east,rect(31-width,-10.5,31-width+.24,7)),upperY);
   const extent=observed.baseline.sight<observed.original.sight?18:12;
   erase(rect(23,-extent,36,3),top+3.3,4.4,{filter:p=>p.role==='envelope'});
   probe('Occupied upper breakout',clip(east,rect(28,-6,30.5,6)),upperY,7.5,true);
   notes.push('Extend the occupied perimeter from the 2A stair and gallery. Protect the two-storey forum and N008 connection.','Open a same-floor view on the shared technology edge; test the return depth against remaining open air.');
 }else{
   const plan=inset(scope,-.75);upperY=ground+9.4;
   const clear=s.roof-ground,depth=open?(feedback&&feedback.walk>0?5.1:4.4):7;
   target=clip(plan,rect(-17,-7,open?5:1.5,Math.min(5.6,10.6-depth-.4)));
   erase(plan,ground-.56,clear+.62);
   shell('Recovered perimeter walls and approach openings',plan,ground,clear,[rect(-24,-2.8,-17,2.8),rect(17,-2.8,24,2.8)]);
   slab('N018 and N022 collaboration floor','floor',plan,ground,0);
   const upper=clip(plan,rect(-1.1,10.6-depth,19.7,10.7));
   slab('N019 software project gallery','floor',upper,upperY,1);
   slab('Software gallery arrival','circulation',rect(-1.25,6.7,2.7,10.2),upperY,1);
   stairs(-17.25,6.8,16,1,3.3,ground,upperY);
   guard('Upper project overlook',clip(upper,rect(3,10.6-depth,18,10.85-depth)),upperY);
   add('Shared exchange roof','roof',plan,s.roof,.6,2);
   probe('N018 to N022 exchange route',rect(-16,-1.6,16,1.6),ground,7.5,true);
   probe('Two-level software forum',target,ground,Math.min(17.2,clear-.2));
   voids.push({id:'Shared technology void',profile:target,y:ground,h:clear-.2});
   notes.push('Recover the lower fields around their saved centroids. Subtract the intervening source plate and retain the surrounding plate, walls and original piers beyond the intervention.','Adjust occupied upper depth to trade project desks for a larger sectional opening.');
 }
 return {parts:parts.filter(p=>!p.body.isEmpty()),keep,checks,voids,walks,notes,upperY,targetArea:target.area(),ground:shop||forum?top:ground};
}
function observationGoal(area){return .18*area;}
module.exports={design};
