import type { CrossSection, Manifold, ManifoldToplevel, Vec2 } from "manifold-3d";
import { faceTriangles } from "@/components/lattice/parseObj";
import { fileToSpec, UNIT_TO_FEET, type ImportedObj, type UnitName, type UpAxis } from "@/components/lattice/types";
import { LATTICE_SLOTS } from "@/components/lattice/slots";
import { formatRuleTarget, type HybridRuleset } from "@/components/hybrid/analyzeHybrid";
import type { Mix } from "./generate";
import { specTriangles } from "@/components/evaluations/meshSection";
import { openMeshContours } from "./openMeshContours";

export const layers = {
  floor: { label: "Floor", color: "#bcb8ab" },
  exterior: { label: "Exterior · 12″", color: "#293847" },
  elevator: { label: "Elevator shaft", color: "#557286" },
} as const;
export type Layer = keyof typeof layers;
export type Sheet = {
  title: string; cut: string; axis: "plan" | "x" | "y"; station: number;
  paths: { layer: Layer; rings: Vec2[][] }[];
};

const doorWidth = 3;
const doorHeight = 7;

function entranceCuts(lib: ManifoldToplevel, contour: CrossSection, inset: CrossSection, wall: CrossSection, keep: <T extends {delete():void}>(value:T)=>T) {
  const candidates = [];
  for (const ring of keep(contour.simplify(0.08)).toPolygons()) {
    const area = ring.reduce((sum, [x, y], i) => {
      const [nx, ny] = ring[(i + 1) % ring.length];
      return sum + x * ny - y * nx;
    }, 0);
    if (area <= 0) continue;
    for (let i = 0; i < ring.length; i++) {
      const [x, y] = ring[i];
      const [endX, endY] = ring[(i + 1) % ring.length];
      const length = Math.hypot(endX - x, endY - y);
      if (length >= doorWidth + .5) candidates.push({ x, y, length, dx: (endX-x)/length, dy: (endY-y)/length });
    }
  }
  candidates.sort((a,b)=>b.length-a.length);
  const openings: CrossSection[] = [];
  for (const { x, y, dx, dy, length } of candidates) {
    const margin = doorWidth / 2 + .2;
    const stations = [margin, length - margin, length / 2];
    for (const center of stations) {
      const left = center - doorWidth / 2, right = center + doorWidth / 2;
      function strip(low: number, high: number, margin = 0) {
        const corners: Vec2[] = [[left-margin,low],[right+margin,low],[right+margin,high],[left-margin,high]];
        return keep(new lib.CrossSection([corners.map(([u,v]): Vec2 => [x + u*dx - v*dy, y + u*dy + v*dx])]));
      }
      if (keep(contour.intersect(strip(-.4,-.3))).area() > .01) continue;
      if (keep(inset.intersect(strip(1.3,1.4))).area() < doorWidth*.1-.01) continue;
      const opening = strip(-.45,1.45);
      if (keep(wall.intersect(opening)).area() < doorWidth-.03) continue;
      const clearance = strip(-.45,1.45,.25);
      if (openings.some(other=>keep(other.intersect(clearance)).area() > .01)) continue;
      openings.push(opening);
      if (openings.length === 2) return openings;
    }
  }
  return openings;
}

export function buildInterior(lib: ManifoldToplevel, mesh: ImportedObj, up: UpAxis, unit: UnitName, mix: Mix, ruleset?: HybridRuleset, elevator = false, fixedTenFootFloors = false) {
  const owners: {delete():void}[] = [];
  const keep = <T extends {delete():void}>(value:T) => { owners.push(value); return value; };
  try {
    const scale = UNIT_TO_FEET[unit];
    const points = new Float32Array(mesh.positions.length);
    for (let i=0; i<points.length; i+=3) {
      const p=fileToSpec(mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2],up);
      points.set(p.map(v=>v*scale),i);
    }
    if (!points.every(Number.isFinite)) throw Error("The OBJ contains invalid coordinates.");
    const indices=Uint32Array.from(mesh.faces.flatMap(f=>faceTriangles(f)).flat());
    function makeSolid() {
      const raw=new lib.Mesh({numProp:3,vertProperties:points,triVerts:indices});
      raw.merge();
      return keep(new lib.Manifold(raw));
    }
    let envelope: Manifold | undefined;
    try {
      envelope=makeSolid();
      if(envelope.volume()<0) {
        for(let i=0;i<indices.length;i+=3) [indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
        envelope=makeSolid();
      }
      if(envelope.status()!=="NoError" || envelope.isEmpty() || envelope.volume()<=0) envelope=undefined;
    } catch (error) {
      if ((error as {code?: string})?.code !== "NotManifold") throw error;
      envelope=undefined;
    }
    const openMesh = envelope ? undefined : openMeshContours(lib, specTriangles(mesh, scale, up));
    const sliceAt = (z: number) => keep(envelope ? envelope.slice(z) : openMesh!.slice(z));
    const active=LATTICE_SLOTS.filter(s=>mix[s.id]>0);
    const total=active.reduce((sum,s)=>sum+mix[s.id],0);
    if(!Number.isFinite(total)||(total>0 && Math.abs(total-100)>0.51)) throw Error("Set the percentages to 100%.");
    const {min,max}=envelope ? envelope.boundingBox() : openMesh!.bounds;
    const height=max[2]-min[2];
    if (height <= 0) throw Error("The OBJ has no height on the selected up axis.");
    const defaultStories=Math.max(1,Math.ceil((height-1e-5)/10));
    const levels=ruleset?.rules.find(rule=>rule.label==="Occupied levels");
    const stories=elevator ? 6 : fixedTenFootFloors ? defaultStories : levels && (levels.max===undefined || levels.max>=levels.min)
      ? Math.max(1,Math.ceil(levels.min),Math.min(defaultStories,Math.floor(levels.max??Infinity)))
      : defaultStories;
    if(stories>200) throw Error("The OBJ exceeds 200 stories. Check its import units.");
    const spacing=stories===defaultStories?10:height/stories;
    const floorStation = (index: number) => {
      const base = min[2] + spacing * index;
      return base + Math.min(4, Math.min(spacing, max[2] - base) * .5);
    };
    let shaftCenter: Vec2 = [(min[0]+max[0])/2, (min[1]+max[1])/2];
    let shaftOpening: CrossSection | undefined;
    let shaftFootprint: CrossSection | undefined;
    if (elevator) {
      const center = shaftCenter;
      const size: Vec2 = [76/12,48/12];
      const opening = keep(lib.CrossSection.square(size,true));
      const holes: CrossSection[] = [];
      const candidates: Vec2[] = [center];
      const boundsCenter = (shape: CrossSection): Vec2 => {
        const bounds = shape.bounds();
        return [(bounds.min[0]+bounds.max[0])/2,(bounds.min[1]+bounds.max[1])/2];
      };
      for (let level = 1; level < stories; level++) {
        const slice = sliceAt(floorStation(level));
        const innerRings = slice.toPolygons().filter(ring => ring.reduce((area,[x,y],index)=>{
          const [nextX,nextY] = ring[(index+1)%ring.length];
          return area+x*nextY-y*nextX;
        },0) < 0);
        const nearest = innerRings.map(ring=>keep(new lib.CrossSection([[...ring].reverse()])))
          .sort((a,b)=>{
            const [ax,ay]=boundsCenter(a), [bx,by]=boundsCenter(b);
            return Math.hypot(ax-center[0],ay-center[1])-Math.hypot(bx-center[0],by-center[1]);
          })[0];
        if (nearest) {
          holes.push(nearest);
          candidates.push(boundsCenter(nearest));
        }
      }
      if (holes.length) {
        const shared = holes.reduce((area,hole)=>keep(area.intersect(hole)));
        if (!shared.isEmpty()) candidates.unshift(boundsCenter(shared));
        const average = candidates.slice(-holes.length).reduce<Vec2>((sum,[x,y])=>[sum[0]+x/holes.length,sum[1]+y/holes.length],[0,0]);
        candidates.push(average);
        let best = -1;
        function consider(candidate: Vec2) {
          const moved = keep(opening.translate(candidate));
          const coverage = holes.reduce((sum,hole)=>sum+keep(moved.intersect(hole)).area(),0);
          if (coverage > best + 1e-6) { best = coverage; shaftCenter = candidate; }
        }
        candidates.forEach(consider);
        for (const step of [1,.5,.25,.125]) {
          const [x,y] = shaftCenter;
          for (const dx of [-step,0,step]) for (const dy of [-step,0,step]) consider([x+dx,y+dy]);
        }
      }
      shaftOpening = keep(opening.translate(shaftCenter));
      shaftFootprint = keep(keep(lib.CrossSection.square([size[0]+1,size[1]+1],true)).translate(shaftCenter));
    }
    const plans:{name:string;station:number;floor:CrossSection}[]=[];
    const solids:{layer:Layer;body:Manifold}[]=[];
    const sheets:Sheet[]=[];
    const warnings:string[]=[];
    let entranceCount = 0;
    for(let i=0;i<stories;i++){
      const base=min[2]+spacing*i;
      const rise=Math.min(spacing,max[2]-base);
      const station=floorStation(i);
      let contour=sliceAt(station);
      // A narrow or disconnected level may miss the usual cut height.
      // Use its occupied projection so the level still gets a floor.
      if(contour.isEmpty()){
        if (envelope) {
          const band=keep(keep(lib.Manifold.cube([max[0]-min[0],max[1]-min[1],rise])).translate([min[0],min[1],base]));
          contour=keep(keep(envelope.intersect(band)).project());
        } else {
          contour=keep(openMesh!.projectBand(base, base+rise));
        }
        if(contour.isEmpty())continue;
        warnings.push("Floor "+(i+1)+" uses the occupied volume projected onto the plan.");
      }
      const deck=Math.min(.5,rise*.15);
      const inset=keep(contour.offset(-1,"Miter"));
      const originalOutline=keep(contour.subtract(inset));
      const outline=shaftFootprint ? keep(originalOutline.subtract(shaftFootprint)) : originalOutline;
      const floor=shaftOpening ? keep(contour.subtract(shaftOpening)) : contour;
      solids.push({layer:"floor",body:keep(keep(floor.extrude(deck)).translate([0,0,base]))});
      const wallBase = base + deck;
      let wall = keep(keep(outline.extrude(rise-deck)).translate([0,0,wallBase]));
      if (i === 0 && rise-deck >= doorHeight) {
        const openings = entranceCuts(lib, contour, inset, outline, keep);
        for (const opening of openings) {
          // Keep the slab intact and cut from its finished surface.
          const cutter = keep(keep(opening.extrude(doorHeight+.001)).translate([0,0,wallBase-.001]));
          wall = keep(wall.subtract(cutter));
        }
        entranceCount = openings.length;
      }
      solids.push({layer:"exterior",body:wall});
      plans.push({name:"Floor plan "+(i+1),station,floor});
    }
    if(!solids.length)throw Error("No occupied floor contours were found in the OBJ.");
    if (shaftOpening && shaftFootprint) {
      const shaftWalls = keep(shaftFootprint.subtract(shaftOpening));
      solids.push({layer:"elevator",body:keep(keep(shaftWalls.extrude(height)).translate([0,0,min[2]]))});
    }
    if (entranceCount < 2) warnings.push("The first-floor outline had room for "+entranceCount+" of the two 3′ × 7′ exterior doors.");
    const explanation = [
      ...(openMesh ? ["The source mesh is open or non-manifold. Floors follow closed section loops where available. Incomplete cuts use estimated outlines from the source faces."] : []),
      elevator ? "Hybrid 1 uses six levels at "+Number(spacing.toFixed(2))+" ft intervals to coordinate the elevator shaft."
        : fixedTenFootFloors ? "Floors start at the base of the OBJ and repeat every 10 ft. Generated "+plans.length+" floor plans."
        : levels && (levels.max === undefined || levels.max >= levels.min)
        ? "The Occupied levels rule targets "+formatRuleTarget(levels)+". Generated "+plans.length+" of "+stories+" planned floors at "+Number(spacing.toFixed(2))+" ft intervals."
        : (levels ? "The Occupied levels targets conflict, so " : "The ruleset has no Occupied levels target, so ")+"the generator used 10 ft intervals and produced "+plans.length+" floor plans.",
      "Each floor follows an OBJ slice. The generator offsets the exterior and interior contour loops inward to form 12-inch walls. If a slice is empty, it uses the occupied projection of that level.",
      ...(elevator ? ["A continuous elevator shaft runs from the base to the top of the OBJ. Its 76 × 48 inch clear opening is aligned to the existing holes on levels 2–6 where present and cut through every slab."] : []),
      "Cut "+entranceCount+" exterior door opening"+(entranceCount===1?"":"s")+" on the first floor. Each opening is 3 ft wide and 7 ft tall from the top of the slab.",
      ...(ruleset?.rules.some(rule => rule.label !== "Occupied levels") ? ["The remaining ruleset criteria describe the source form and are shown for reference."] : []),
    ];
    const lines=["# Units: "+unit+"; "+up.toUpperCase()+"-up","# Typology mix",...active.map(s=>"# - "+s.name+": "+mix[s.id]+"%")];
    let vertexOffset=1;
    for(const {layer,body} of solids) {
      lines.push("g "+layer);
      const model=body.getMesh();
      for(let i=0;i<model.vertProperties.length;i+=model.numProp) {
        const [x,y,z]=model.vertProperties.subarray(i,i+3);
        lines.push("v "+(up==="z"?[x,y,z]:[x,z,-y]).map(v=>v/scale).join(" "));
      }
      for(let i=0;i<model.triVerts.length;i+=3)
        lines.push("f "+Array.from(model.triVerts.subarray(i,i+3),v=>v+vertexOffset).join(" "));
      vertexOffset+=model.vertProperties.length/model.numProp;
    }
    function draw(title:string,axis:Sheet["axis"],station:number, bodies:typeof solids) {
      const paths:Sheet["paths"]=[];
      for(const {layer,body} of bodies) {
        const cut=keep(body.slice(station));
        if(cut.isEmpty()) continue;
        const rings=cut.toPolygons();
        // X-normal rotation yields (-Z,Y), Y-normal rotation yields (X,-Z).
        paths.push({layer,rings: rings.map(r=>r.map(([x,y]):Vec2=>axis==="x"?[y,-x]:axis==="y"?[x,-y]:[x,y]))});
      }
      return {title,axis,station,cut:(axis==="plan"?"Z":axis.toUpperCase())+" = "+station.toFixed(2)+" ft",paths};
    }
    for(const plan of plans){
      const sheet=draw(plan.name,"plan",plan.station,solids);
      sheet.paths.unshift({layer:"floor",rings:plan.floor.toPolygons()});
      sheets.push(sheet);
    }
    for(const axis of ["x","y"] as const) {
      const k=axis==="x"?0:1;
      const rotated=solids.map(({layer,body})=>({layer,body:keep(body.rotate(axis==="x"?[0,-90,0]:[90,0,0]))}));
      const name=axis==="x"?"Section A–A":"Section B–B";
      // Pick the nearest occupied cut to center when an atrium separates wings.
      const candidates=[.5,.45,.55,.3,.7,.15,.85];
      let drawing=draw(name,axis,elevator ? shaftCenter[k] : min[k]+(max[k]-min[k])*candidates[0],rotated);
      for(const fraction of candidates.slice(1)) {
        if(drawing.paths.length)break;
        drawing=draw(name,axis,min[k]+(max[k]-min[k])*fraction,rotated);
      }
      if(!drawing.paths.length) {
        const sample=rotated[0].body.boundingBox();
        drawing=draw(name,axis,(sample.min[2]+sample.max[2])/2,rotated);
      }
      sheets.push(drawing);
    }
    return {obj:lines.join("\n")+"\n",sheets,warnings,explanation};
  } finally { for(const item of owners.reverse()) item.delete(); }
}
