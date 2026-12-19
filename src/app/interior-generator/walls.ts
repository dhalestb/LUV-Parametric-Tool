import type { CrossSection, Manifold, ManifoldToplevel, Vec2 } from "manifold-3d";
import { faceTriangles } from "@/components/lattice/parseObj";
import { fileToSpec, UNIT_TO_FEET, type ImportedObj, type UnitName, type UpAxis } from "@/components/lattice/types";
import { LATTICE_SLOTS } from "@/components/lattice/slots";
import { formatRuleTarget, type HybridRuleset } from "@/components/hybrid/analyzeHybrid";
import type { Mix } from "./generate";
import { specTriangles } from "@/components/evaluations/meshSection";
import { openMeshContours } from "./openMeshContours";
import { stairSize, fitExitStair } from "./exitStair";
import { elevatorBank, bankSize } from "./elevatorBank";

import { fitRectangle, type Rect } from "./roomLayout";

export const layers = {
  floor: { label: "Floor", color: "#bcb8ab" },
  exterior: { label: "Exterior · 12″", color: "#293847" },
  voidWall: { label: "Void wall · 12″", color: "#526170" },
  elevator: { label: "Elevator shaft", color: "#557286" },
  elevatorDoors: { label: "Elevator doors", color: "#416c71" },
  guard: { label: "Bridge guardrail", color: "#48655a" },
  stair: { label: "Exit stair and landings", color: "#90643e" },
  stairEnclosure: { label: "Exit stair enclosure", color: "#75565a" },
  doors: { label: "Exterior doors", color: "#326966" },
} as const;
export type Layer = keyof typeof layers;
export type Sheet = {
  title: string; cut: string; axis: "plan" | "x" | "y"; station: number;
  paths: { layer: Layer; rings: Vec2[][]; projection?: "above" | "below" }[];
};

const doorHeight = 7;
type Keep = <T extends {delete(): void}>(value: T) => T;
type Entrance = {cut: CrossSection; width: number; leaves: CrossSection[]; jambs?: CrossSection};
export type DoorLayout = "standard" | "none" | "centered";

// Across the door span, find the frontmost occupied interval on every vertical
// ray. Polygon edges are linear between vertex events, so endpoints suffice.
function frontBand(shape: CrossSection, left: number, right: number) {
  const rings = shape.toPolygons();
  const events = [...new Set([left, right, ...rings.flat().map(([x]) => x).filter(x => x > left && x < right)])].sort((a,b) => a-b);
  let front = Infinity, recess = -Infinity, back = Infinity;
  for (let i = 1; i < events.length; i++) {
    const a = events[i-1], b = events[i], mid = (a+b)/2;
    const edges = rings.flatMap(ring => ring.flatMap(([x,y], j) => {
      const [nx,ny] = ring[(j+1)%ring.length];
      if ((x > mid) === (nx > mid)) return [];
      return [(station: number) => y + (station-x)*(ny-y)/(nx-x)];
    })).sort((p,q) => p(mid)-q(mid));
    if (edges.length < 2) return;
    front = Math.min(front, edges[0](a), edges[0](b));
    recess = Math.max(recess, edges[0](a), edges[0](b));
    back = Math.min(back, edges[1](a), edges[1](b));
  }
  return {front, recess, back};
}

function hybridThreeEntrances(lib: ManifoldToplevel, contour: CrossSection, inset: CrossSection, wall: CrossSection, keep: Keep) {
  const bounds = contour.bounds();
  const centerX = (bounds.min[0]+bounds.max[0])/2;
  const wide = bounds.max[0]-bounds.min[0] >= bounds.max[1]-bounds.min[1];
  const mirror = (shape: CrossSection) => keep(keep(shape.scale([-1,1])).translate([2*centerX,0]));
  const openings: Entrance[] = [];

  function place(width: number, reflected: boolean) {
    // Express both halves in the first door's coordinate system. One hinge
    // depth then works on both sides, even on an asymmetric facade.
    const contours = reflected ? [contour,mirror(contour)] : [contour];
    const insets = reflected ? [inset,mirror(inset)] : [inset];
    for (const angle of wide ? [0,180,90,270] : [90,270,0,180]) {
      const faces = contours.map(shape => keep(shape.rotate(angle)));
      const interiors = insets.map(shape => keep(shape.rotate(angle)));
      const {min,max} = faces[0].bounds();
      const stations = reflected ? [.25,.75,.2,.8,.3,.7,.15,.85,.35,.65,.5] : [.5];
      for (const fraction of stations) {
        const center = min[0]+(max[0]-min[0])*fraction;
        const left = center-width/2, right = center+width/2;
        const bands = faces.map(face => frontBand(face,left-.15,right+.15));
        const innerBands = interiors.map(face => frontBand(face,left-.15,right+.15));
        if (bands.some(band=>!band) || innerBands.some(band=>!band)) continue;
        const hinge = Math.max(...bands.map(band=>band!.recess))+.02;
        const depth = Math.max(...innerBands.map(band=>band!.recess))+.1;
        const front = Math.min(...bands.map(band=>band!.front));
        if (depth <= hinge || depth+.1 >= Math.min(...[...bands,...innerBands].map(band=>band!.back))) continue;
        function strip(x: number, end: number, y: number, far: number) {
          const rect = keep(lib.CrossSection.square([end-x,far-y]));
          return keep(keep(rect.translate([x,y])).rotate(-angle));
        }
        const cut = strip(left,right,front-3.1,depth);
        const cuts = reflected ? [cut,mirror(cut)] : [cut];
        if (cuts.some(c => keep(wall.intersect(c)).area()<width-.1)) continue;
        const clearance = keep(cut.offset(.25,"Miter"));
        if (reflected && !keep(clearance.intersect(cuts[1])).isEmpty()) continue;
        if (cuts.some(c => openings.some(other => !keep(keep(c.offset(.25,"Miter")).intersect(other.cut)).isEmpty()))) continue;
        const jambs = keep(strip(left-.15,left,hinge,depth).add(strip(right,right+.15,hinge,depth)));
        const leaves = [strip(left,left+.125,hinge-3,hinge)];
        if (!reflected) leaves.push(strip(right-.125,right,hinge-3,hinge));
        openings.push({width,cut,jambs,leaves});
        if (reflected) openings.push({width,cut:cuts[1],jambs:mirror(jambs),leaves:leaves.map(mirror)});
        return;
      }
    }
  }
  place(6,false);
  place(3,true);
  return openings;
}

function entranceCuts(lib: ManifoldToplevel, contour: CrossSection, inset: CrossSection, wall: CrossSection,
  keep: Keep, centered: boolean) {
  if (centered) return hybridThreeEntrances(lib,contour,inset,wall,keep);
  const requested = [6,3,3];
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
      if (length >= 3.5) candidates.push({ x, y, length, dx: (endX-x)/length, dy: (endY-y)/length });
    }
  }
  candidates.sort((a,b)=>b.length-a.length);
  const openings: Entrance[] = [];
  for (const doorWidth of requested) {
    placement: for (const { x, y, dx, dy, length } of candidates) {
      if (length < doorWidth + .5) continue;
      const margin = doorWidth / 2 + .2;
      const stations = [length / 2, margin, length - margin];
      for (const center of stations) {
        const left = center - doorWidth / 2, right = center + doorWidth / 2;
        function strip(low: number, high: number, start = left, end = right) {
          const corners: Vec2[] = [[start,low],[end,low],[end,high],[start,high]];
          return keep(new lib.CrossSection([corners.map(([u,v]): Vec2 => [x + u*dx - v*dy, y + u*dy + v*dx])]));
        }
        if (keep(contour.intersect(strip(-.4,-.3))).area() > .01) continue;
        if (keep(inset.intersect(strip(1.3,1.4))).area() < doorWidth*.1-.01) continue;
        const opening = strip(-.45,1.45);
        if (keep(wall.intersect(opening)).area() < doorWidth-.03) continue;
        const clearance = strip(-.45,1.45,left-.25,right+.25);
        if (openings.some(other=>keep(other.cut.intersect(clearance)).area() > .01)) continue;
        const leaves = doorWidth === 6
          ? [strip(-3,0,left,left+.125), strip(-3,0,right-.125,right)]
          : [];
        if (leaves.some(leaf => keep(contour.intersect(leaf)).area() > .001)) continue;
        openings.push({ cut: opening, width: doorWidth, leaves });
        break placement;
      }
    }
  }
  return openings;
}

export function buildInterior(lib: ManifoldToplevel, mesh: ImportedObj, up: UpAxis, unit: UnitName, mix: Mix, ruleset?: HybridRuleset, elevator = false, fixedTenFootFloors = false, doors: DoorLayout = "standard", highestReachable = elevator) {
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
      const deck = Math.min(.5, Math.min(spacing, max[2]-base)*.15);
      return base + deck + 4;
    };
    let shaftCenter: Vec2 = [(min[0]+max[0])/2, (min[1]+max[1])/2];
    let bank: ReturnType<typeof elevatorBank> | undefined;
    let reservedStair: Rect | undefined;
    const plans:{name:string;station:number;floor:CrossSection}[]=[];
    const solids:{layer:Layer;body:Manifold}[]=[];
    const sheets:Sheet[]=[];
    const warnings:string[]=[];
    let entranceCount = 0;
    let doubleDoors = false;
    const levelsToBuild: { index: number; base: number; rise: number; station: number; contour: CrossSection; deck: number }[] = [];
    for(let i=0;i<stories;i++){
      const base=min[2]+spacing*i;
      const rise=Math.min(spacing,max[2]-base);
      const station=floorStation(i);
      let contour=sliceAt(station < base+rise ? station : base+rise*.5);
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
      levelsToBuild.push({ index: i, base, rise, station, contour, deck });
    }
    if (!levelsToBuild.length) throw Error("No occupied floor contours were found in the OBJ.");
    const sourceName = mesh.filename.split(/[\\/]/).pop() ?? mesh.filename;
    const isVertical = /^(?:1[\s_-]+)?vertical(?:[\s_-]+feet)?\.obj$/i.test(sourceName);
    const targetFloor = isVertical && !highestReachable ? Math.min(5, stories) : stories;
    let stairFloorCount = 0;
    let exitStair: ReturnType<typeof fitExitStair>;
    let stairConflict = "No continuous enclosed stair footprint fits the interior floor contours.";
    if (targetFloor > 1 && envelope) {
      const block = envelope;
      // Project the entire missing volume across the band. A void between
      // two floor cuts must disqualify the same XY footprint.
      function missingFootprint(bottom: number, top: number) {
        const slab = keep(lib.Manifold.cube([max[0]-min[0], max[1]-min[1], top-bottom]));
        const band = keep(slab.translate([min[0],min[1],bottom]));
        return keep(keep(band.subtract(block)).project());
      }
      if (elevator && levelsToBuild.length === stories) {
        const floors = levelsToBuild.map(level => level.base + level.deck);
        const top = floors[floors.length-1] + doorHeight;
        const shared = levelsToBuild.map(level=>keep(level.contour.offset(-1,"Miter")))
          .reduce((area,next)=>keep(area.intersect(next)));
        const clear = keep(shared.subtract(missingFootprint(floors[0],top)));
        const stair = stairSize(floors);
        const approach = Math.max(stair.approach,bankSize.landing);
        const combined = stair.length + approach + bankSize.x;
        const fitsPair = (w:number,d:number)=>w>=combined && d>=Math.max(stair.width,bankSize.y);
        const south = keep(keep(lib.CrossSection.square([max[0]-min[0],(max[1]-min[1])/2])).translate([min[0],min[1]]));
        const pair = fitRectangle(keep(clear.intersect(south)),fitsPair) ?? fitRectangle(clear,fitsPair);
        const room = pair ?? fitRectangle(clear,(w,d)=>w>=bankSize.x+bankSize.landing && d>=bankSize.y);
        if (room) {
          const cy = (room.y0+room.y1)/2;
          const length = pair ? combined : bankSize.x+bankSize.landing;
          const left = (room.x0+room.x1-length)/2;
          shaftCenter = [left+length-bankSize.x/2,cy];
          const proposed = elevatorBank(lib,shaftCenter,keep);
          const occupied = keep(proposed.footprint.add(proposed.landing));
          if (keep(occupied.subtract(clear)).area()<1e-5) {
            bank = proposed;
            if (pair) reservedStair = {x0:left,x1:left+stair.length+stair.approach,y0:cy-stair.width/2,y1:cy+stair.width/2};
          }
        }
      }
      let common = levelsToBuild[0].contour;
      const candidates: { count: number; plan: CrossSection; top: number }[] = [];
      const elevations: number[] = [];
      for (let i = 0; i < targetFloor; i++) {
        const level = levelsToBuild[i];
        if (!level || level.index !== i) {
          stairConflict = "Floor "+(i+1)+" has no occupied floor contour for a landing.";
          break;
        }
        const { base, rise, deck, contour } = level;
        const finished = base + deck;
        elevations.push(finished);
        let interior = keep(contour.offset(-1, "Miter"));
        if (bank) interior = keep(interior.subtract(bank.footprint));
        if (bank && !reservedStair) interior = keep(interior.subtract(bank.landing));
        const ceiling = base + rise;
        if (finished + 7 > ceiling + 1e-6) {
          stairConflict = "Floor "+(i+1)+" lacks the 7 ft clearance for the stair entrance.";
          break;
        }
        const landingRoom = keep(interior.subtract(missingFootprint(finished, finished+80/12)));
        if (keep(landingRoom.offset(-2.24, "Round")).isEmpty()) {
          stairConflict = "Floor "+(i+1)+" cannot accommodate a 54-inch-wide landing with 80 inches of headroom inside the occupied contour.";
          break;
        }
        const interiorThroughLevel = keep(common.intersect(interior));
        if (i > 0 && (highestReachable || i+1 === targetFloor)) {
          const top = i+1 === stories && !highestReachable ? ceiling : finished+7;
          const plan = keep(interiorThroughLevel.subtract(missingFootprint(base, top)));
          const size = stairSize(elevations);
          const required = size.length * size.width;
          const available = plan.area();
          if (available < required) {
            stairConflict = `Floors 1–${i+1} share ${available.toFixed(1)} sq ft clear of the envelope voids, walls and elevator. The enclosed switchback needs ${required.toFixed(1)} sq ft before its approach landing.`;
            // Higher destinations must pass through this entire band.
            break;
          }
          candidates.push({count: i+1, plan, top});
        }
        if (i+1 < targetFloor) {
          // The enclosure starts on the finished ground floor. Higher levels
          // also need clearance through the slab for the arriving flight.
          const stairBase = i === 0 ? finished : base;
          common = keep(interiorThroughLevel.subtract(missingFootprint(stairBase, ceiling)));
        }
      }
      // Generate geometry once for the highest continuous fit, keeping every
      // slab above its terminal landing intact.
      for (const candidate of candidates.reverse()) {
        exitStair = fitExitStair(lib, candidate.plan, elevations.slice(0, candidate.count), candidate.top, keep, elevator, reservedStair);
        if (exitStair) {
          stairFloorCount = candidate.count;
          break;
        }
        stairConflict = "The enclosed switchback and its approach cannot fit continuously from floor 1 through floor "+candidate.count+".";
      }
    }
    if (exitStair) {
      solids.push({ layer: "stairEnclosure", body: exitStair.enclosure });
      for (const body of exitStair.stairs) solids.push({ layer: "stair", body });
    } else if (stories > 1) {
      warnings.push(envelope ? stairConflict : "Interior stair placement requires a closed OBJ to verify the stair stays inside the building and clear of every void.");
    }
    if (elevator && !bank) warnings.push("The elevator pair and landing could not fit outside the original core on every level.");
    let shaftWalls = bank && envelope && keep(keep(keep(bank.shell.extrude(height)).translate([0,0,min[2]])).intersect(envelope));
    for (const { index: i, base, rise, station, contour, deck } of levelsToBuild) {
      const inset=keep(contour.offset(-1,"Miter"));
      const outline=keep(contour.subtract(inset));
      let floor=bank ? keep(contour.subtract(bank.opening)) : contour;
      if (i > 0 && i < stairFloorCount && exitStair) floor = keep(floor.subtract(exitStair.opening));
      solids.push({layer:"floor",body:keep(keep(floor.extrude(deck)).translate([0,0,base]))});
      const wallBase = base + deck;
      let wall = keep(keep(outline.extrude(rise-deck)).translate([0,0,wallBase]));
      if (bank && shaftWalls && rise-deck >= doorHeight) {
        const openingAtFloor = (shape: CrossSection) => keep(keep(shape.extrude(doorHeight)).translate([0,0,wallBase]));
        shaftWalls = keep(shaftWalls.subtract(openingAtFloor(bank.doorCuts)));
        solids.push({layer:"elevatorDoors",body:openingAtFloor(bank.openDoors)});
      }
      if (i === 0 && rise-deck >= doorHeight && doors !== "none") {
        const openings = entranceCuts(lib, contour, inset, outline, keep, doors === "centered");
        for (const { cut, width, leaves, jambs } of openings) {
          // Keep the slab intact and cut from its finished surface.
          const cutter = keep(keep(cut.extrude(doorHeight+.001)).translate([0,0,wallBase-.001]));
          wall = keep(wall.subtract(cutter));
          if (jambs) wall = keep(wall.add(keep(keep(jambs.extrude(doorHeight)).translate([0,0,wallBase]))));
          if (width === 6) doubleDoors = true;
          else entranceCount++;
          for (const leaf of leaves) {
            const panel = keep(keep(leaf.extrude(doorHeight)).translate([0,0,wallBase]));
            solids.push({ layer: "doors", body: panel });
          }
        }
      }
      // Manifold returns clockwise rings for holes. Split their existing wall
      // bands from the facade so ghosting the shell keeps void walls visible.
      const holes = contour.toPolygons().filter(ring => ring.reduce((area, [x,y], j) => {
        const [nx,ny] = ring[(j+1)%ring.length];
        return area + x*ny - nx*y;
      }, 0) < 0);
      if (holes.length) {
        const voids = keep(new lib.CrossSection(holes, "Negative"));
        const band = keep(keep(voids.offset(1, "Miter")).subtract(voids));
        const mask = keep(keep(band.extrude(rise-deck)).translate([0,0,wallBase]));
        const voidWall = keep(wall.intersect(mask));
        if (!voidWall.isEmpty()) solids.push({layer:"voidWall",body:voidWall});
        wall = keep(wall.subtract(mask));
      }
      if (!wall.isEmpty()) solids.push({layer:"exterior",body:wall});
      plans.push({name:"Floor plan "+(i+1),station,floor});
    }
    if (shaftWalls) solids.push({layer:"elevator",body:shaftWalls});
    if (doors !== "none" && entranceCount < 2) warnings.push(doors === "centered" ? "The facade has insufficient clearance for both mirrored single doors." : "The first-floor outline had room for "+entranceCount+" of the two 3′ × 7′ exterior doors.");
    if (doors !== "none" && !doubleDoors) warnings.push(doors === "centered" ? "The facade centerlines have insufficient clearance for the 6′ × 7′ double doors." : "No first-floor wall could accommodate the 6′ × 7′ exterior double doors.");
    if (exitStair) warnings.push("Egress review is needed for handrails and guards, rated assemblies and opening protectives, exit capacity and count, and the discharge path to the exterior.");
    const explanation = [
      "Source height: "+Number(height.toFixed(3))+" ft ("+mesh.filename+", "+unit+", "+up.toUpperCase()+" up).",
      ...(exitStair && stairFloorCount < stories ? ["The interior stair stops at floor "+stairFloorCount+". "+stairConflict] : []),
      ...(openMesh ? ["The source mesh is open or non-manifold. Floors follow closed section loops where available. Incomplete cuts use estimated outlines from the source faces."] : []),
      elevator ? "Hybrid 1 uses six levels at "+Number(spacing.toFixed(2))+" ft intervals to coordinate the elevator shaft."
        : fixedTenFootFloors ? "Floors start at the base of the OBJ and repeat every 10 ft. Generated "+plans.length+" floor plans."
        : levels && (levels.max === undefined || levels.max >= levels.min)
        ? "The Occupied levels rule targets "+formatRuleTarget(levels)+". Generated "+plans.length+" of "+stories+" planned floors at "+Number(spacing.toFixed(2))+" ft intervals."
        : (levels ? "The Occupied levels targets conflict, so " : "The ruleset has no Occupied levels target, so ")+"the generator used 10 ft intervals and produced "+plans.length+" floor plans.",
      "Each floor follows an OBJ slice. The generator offsets the exterior and interior contour loops inward to form 12-inch walls. If a slice is empty, it uses the occupied projection of that level.",
      ...(bank ? ["The elevator pair sits outside the original core. Both short-side doors open west onto a shared landing on the existing floor plate."] : []),
      ...(doors !== "none" ? ["Cut "+entranceCount+" exterior door opening"+(entranceCount===1?"":"s")+" on the first floor. Each opening is 3 ft wide and 7 ft tall from the top of the slab."] : []),
      ...(doubleDoors ? ["Added a 6 ft wide × 7 ft tall first-floor double-door opening with two modeled 3 ft leaves shown open. Verify at least 32 in clear through one leaf and 80 in clear height with the selected hardware and frame (FBC Building §1010.1.1)."] : []),
      ...(exitStair ? [`Added a switchback exit stair linking ${stairFloorCount} floors, with 54 in wide flights, 11 in treads and risers sized between 4 and 7 in (FBC Building §1011). The modeled enclosure requires a rated assembly designed for ${stairFloorCount >= 4 ? "at least 2 hours" : "at least 1 hour"} under §1023.2, subject to the floor assembly rating.`]
        : stories === 1 ? ["One occupied level was generated, so there are no occupied levels to connect with an exit stair."] : []),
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
      const sheet=draw(plan.name,"plan",plan.station,solids.filter(s=>s.layer!=="stair"));
      sheet.cut += " · 4 ft above finished floor";
      sheet.paths.unshift({layer:"floor",rings:plan.floor.toPolygons()});
      const finished = plan.station-4;
      for (const {layer,body} of solids) {
        if (layer !== "stair" && layer !== "guard") continue;
        const top = body.boundingBox().max[2];
        if (top < finished-4-1e-5 || top > plan.station+1e-5) continue;
        const footprint = keep(body.project());
        const below = top < finished;
        const visible = below ? keep(footprint.subtract(plan.floor)) : footprint;
        if (!visible.isEmpty()) sheet.paths.push({layer,rings:visible.toPolygons(),projection:layer==="stair" ? (below?"below":"above") : undefined});
      }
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
    if (exitStair) {
      const axis = exitStair.turned ? "x" : "y";
      const rotated = solids.map(({ layer, body }) => ({ layer, body: keep(body.rotate(axis === "x" ? [0,-90,0] : [90,0,0])) }));
      sheets.push(draw("Exit stair section C–C", axis, exitStair.section, rotated));
    }
    return {obj:lines.join("\n")+"\n",sheets,warnings,explanation};
  } finally { for(const item of owners.reverse()) item.delete(); }
}
