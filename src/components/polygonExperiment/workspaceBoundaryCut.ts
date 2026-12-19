import type {CrossSection,ManifoldToplevel} from 'manifold-3d';
import type {Point,Ring} from './territories';
import {cutArea} from './cutArea';

// If the original strip layout cannot seat the forms, divide the same
// permitted polygon into adjacent groups in seed order. Each split follows
// the longer local axis so small shares don't become long, narrow strips.
export function workspaceCuts(api:ManifoldToplevel,region:CrossSection,targets:number[],
  rotation:number,clustering:number,tolerance:number,own:(s:CrossSection)=>CrossSection){
  const result:{piece:CrossSection;normal:Point}[]=[];
  const radians=rotation*Math.PI/180;
  const axes:Point[]=[[Math.cos(radians),Math.sin(radians)],[-Math.sin(radians),Math.cos(radians)]];
  const spread=(100-clustering)/100;
  function divide(shape:CrossSection,areas:number[],direction:Point){
    if(areas.length===1){result.push({piece:shape,normal:direction});return;}
    const points=shape.toPolygons().flat();
    const range=([u,v]:Point)=>{
      const projected=points.map(([x,y])=>x*u+y*v);
      return [Math.min(...projected),Math.max(...projected)];
    };
    const spans=axes.map(axis=>{const [lo,hi]=range(axis);return hi-lo;});
    const normal=axes[spans[0]>=spans[1]?0:1];
    const total=shape.area();
    let split=1,target=areas[0],sum=target;
    for(let i=1;i<areas.length-1;i++){
      sum+=areas[i];
      if(Math.abs(sum-total/2)<Math.abs(target-total/2)){split=i+1;target=sum;}
    }
    // At 100% clustering the divider is straight. At lower clustering
    // interlock the groups in proportion to the smaller group's mean depth.
    const [lo,hi]=range([-normal[1],normal[0]]);
    const depth=spread*Math.min(target,total-target)/(hi-lo);
    const seam:Point[]|undefined=spread===0?undefined:[
      [0,lo-1],[depth*.24,lo+(hi-lo)*.25],[0,(lo+hi)/2],[-depth*.24,lo+(hi-lo)*.75],[0,hi+1]
    ];
    const left=own(cutArea(api,shape,points,normal,target,tolerance,seam));
    const right=own(shape.subtract(left));
    divide(left,areas.slice(0,split),normal);
    divide(right,areas.slice(split),normal);
  }
  divide(region,targets,axes[0]);
  return result;
}

// A Boolean cut can visit a vertex twice and tie two components together
// at a point. Split the walk into closed loops without moving any vertices.
// Keep their winding so the NonZero fill still distinguishes courtyards.
export function splitPointContacts(ring:Ring):Ring[]{
  const path:Ring=[],loops:Ring[]=[],indices=new Map<string,number>();
  for(const p of ring){
    const key=p.join(','),start=indices.get(key);
    if(start===undefined){
      indices.set(key,path.length);path.push(p);
      continue;
    }
    const tail=path.splice(start+1);
    for(const q of tail)indices.delete(q.join(','));
    if(tail.length>=2)loops.push([p,...tail]);
  }
  if(path.length>=3)loops.push(path);
  return loops;
}

// A clustered sweep can leave a small return connected to the last territory
// only by a backtracking boundary. Give it to the preceding workspace if they
// share an edge, trading the same area along their common interior boundary.
export function balanceWorkspaceTip(api:ManifoldToplevel,region:CrossSection,cut:CrossSection,
  diameter:number,tolerance:number,own:(s:CrossSection)=>CrossSection){
  const rest=own(region.subtract(cut)),rings=rest.toPolygons();
  if(rings.length!==1)return cut;
  const loops=splitPointContacts(rings[0]);
  if(loops.length!==2)return cut;
  const split=own(own(new api.CrossSection(loops,'NonZero')).simplify(1e-6));
  const parts=split.decompose().map(own).sort((a,b)=>b.area()-a.area());
  if(parts.length!==2)return cut;
  const [main,tip]=parts;
  if(!own(tip.offset(-diameter/2)).isEmpty()||own(main.offset(-diameter/2)).isEmpty())return cut;
  const extended=own(own(cut.add(tip)).simplify(1e-6)),contours=extended.toPolygons();
  if(contours.length!==1||splitPointContacts(contours[0]).length!==1)return cut;

  // Moving one vertex perpendicular to the chord between its neighbours
  // changes area by half the chord length times the displacement. Choose
  // the longest shared chord to minimise movement. Leave site edges fixed.
  const ring=contours[0],shared=new Set(main.toPolygons().flat().map(p=>p.join(',')));
  let index=-1,span=0,delta:Point=[0,0];
  for(let i=0;i<ring.length;i++){
    const a=ring[(i+ring.length-1)%ring.length],b=ring[(i+1)%ring.length];
    if(![a,ring[i],b].every(p=>shared.has(p.join(','))))continue;
    const x=b[0]-a[0],y=b[1]-a[1],length=Math.hypot(x,y);
    if(length>span){index=i;span=length;delta=[-y,x];}
  }
  if(index<0)return cut;
  const scale=2*(extended.area()-cut.area())/(span*span);
  const [x,y]=ring[index];
  ring[index]=[x+delta[0]*scale,y+delta[1]*scale];
  const balanced=own(new api.CrossSection([ring],'NonZero'));
  if(Math.abs(balanced.area()-cut.area())>tolerance||
     own(balanced.subtract(extended)).area()>tolerance||
     own(tip.subtract(balanced)).area()>tolerance)return cut;
  const remainder=own(region.subtract(balanced)).toPolygons();
  if(remainder.length!==1||splitPointContacts(remainder[0]).length!==1)return cut;
  return balanced;
}
