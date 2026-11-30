import type { IntersectionPlacement } from "../architecturalConnections";
import type { OfficePlate, OfficeSlot, Pt } from "./contracts";
import { cornerGuide, outerCornerTip } from "./folded-undulating-guide-rules";
import {cascadeGuideSizing} from "./cascaded-guide-sizes";

const tolerance=1e-7;
const distance=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

/** Clipping locates the contacts. The L tips, in perimeter order, draw the floor. */
export function cascadeExtensionTracer(slots: OfficeSlot[], source: IntersectionPlacement[], fieldCorners: Pt[]) {
  const loops: Record<string,number[]>={};
  const previous=new Map<string,IntersectionPlacement>();
  for(const p of source){
    if(!p.cascadeExtension) continue;
    const {key,contact}=p.cascadeExtension;
    if(previous.has(key) || !Array.isArray(contact) || contact.length!==2 || !contact.every(Number.isFinite))
      throw Error("Cascaded extension Ls need unique, valid contact references.");
    if(p.letter!=="L" || p.rx!==0 || p.ry!==0 || p.scaleX!==1 || p.scaleY!==1)
      throw Error("Cascaded extension guides must be horizontal Ls with uniform plan scale.");
    previous.set(key,p);
  }
  const added:number[]=[];
  const [min,,max]=fieldCorners;
  function trace(plate:OfficePlate, owner:string, receivingGuides:number[], guideSize:number):OfficePlate {
    const z=plate.zTop-plate.thickness/2;
    const points=plate.polygon;
    const ids=points.map((point,i)=>{
      // Share existing base/tier corners and contacts belonging to two coplanar fills.
      const existing=[...receivingGuides,...added].find(index=>{
        const guide=slots[index];
        return Math.abs(guide.z-z)<tolerance && distance(outerCornerTip(guide),point)<tolerance;
      });
      if(existing!==undefined) return existing;
      const west=Math.abs(point[0]-min[0])<tolerance, east=Math.abs(point[0]-max[0])<tolerance;
      const south=Math.abs(point[1]-min[1])<tolerance, north=Math.abs(point[1]-max[1])<tolerance;
      // Some rear fills also turn where the continued base rails meet inside the field.
      const side=(west?"W":east?"E":"")+(south?"S":north?"N":"") || "return";
      const key=`${owner}/${side}/${i}`;
      const neighbors=[points[(i+points.length-1)%points.length],points[(i+1)%points.length]];
      const adjacent=Math.min(...neighbors.map(p=>distance(p,point)));
      const size=cascadeGuideSizing.corner(guideSize,adjacent);
      // At a perimeter segment, aim one leg along the segment and the other
      // into the field. A field corner fixes both inward directions.
      const alongX=(south||north) && neighbors.find(p=>Math.abs(p[1]-point[1])<tolerance);
      const alongY=(west||east) && neighbors.find(p=>Math.abs(p[0]-point[0])<tolerance);
      const right=west || (!east && (alongX?alongX[0]>point[0]:point[0]<(min[0]+max[0])/2));
      const up=south || (!north && (alongY?alongY[1]>point[1]:point[1]<(min[1]+max[1])/2));
      const yaw=up?(right?0:90):(right?270:180);
      const slot=cornerGuide(point,z,yaw,size,"extension").slot;
      const old=previous.get(key);
      if(old && distance(old.cascadeExtension!.contact,point)<tolerance) {
        // A changed parent rail obtains a new intersection. On the same rail,
        // read the saved letter and reject a tip pulled away from the joint.
        const tip=outerCornerTip(old);
        if(distance(tip,point)>tolerance)
          throw Error("Cascaded extension L must meet its receiving rail and field boundary or return corner. Move the defining plate edge to relocate the contact.");
        if(old.scale===size && old.rz===yaw) { slot.x=old.x; slot.y=old.y; }
        else Object.assign(slot,cornerGuide(tip,z,yaw,size,"extension").slot);
      }
      slot.cascadeExtension={key,contact:point};
      const index=slots.push(slot)-1;
      added.push(index);
      return index;
    });
    loops[plate.id]=ids;
    return {...plate,polygon:ids.map(index=>outerCornerTip(slots[index]))};
  }
  return {trace,loops};
}
