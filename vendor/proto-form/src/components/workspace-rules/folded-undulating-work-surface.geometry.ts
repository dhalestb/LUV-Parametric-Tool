import { carvingRuleFor, usesTierGuides } from "./cascaded-runs";
import { cascadeArchitectureRules } from "./cascaded-terraced-plates.rules";
// Architecture assembly policy owned exclusively by folded-undulating-work-surface.
import type { CrossSection, Manifold, ManifoldToplevel, Rect } from "manifold-3d/manifold";
import type { OfficePlan, Pt } from "./contracts";
import { baseCarvingRule, roofClearanceRule } from "./folded-undulating-work-surface.rules";

export type OfficeWorkspaceSolids = {
  /** Massing without perimeter walls — used for the main viewer mesh. */
  form: Manifold | null;
  /** Separate wall solids for a live show/hide toggle. */
  walls: Manifold | null;
  /** form ∪ walls for validation / volume. */
  combined: Manifold | null;
  basePlateArea?: { original: number; retained: number; footings: number };
  mainPlateRoute?: MainPlateRoute;
};

type MainPlateRoute = { axis: "X" | "Y"; kind: "center" | "around-cuts"; clearWidth: number };
const PLAN_AXES = [0, 1] as const;

function planBounds(polygon: Pt[]): Rect {
  return {
    min: [Math.min(...polygon.map(point => point[0])), Math.min(...polygon.map(point => point[1]))],
    max: [Math.max(...polygon.map(point => point[0])), Math.max(...polygon.map(point => point[1]))],
  };
}

function rectangle({ min, max }: Rect): Pt[] {
  return [min, [max[0], min[1]], max, [min[0], max[1]]];
}

/** Rank crossings by the widest square clearance that fits along the whole path. */
export function widestMainPlateRoute(floor: CrossSection, outline: Rect): MainPlateRoute | undefined {
  const span = PLAN_AXES.map(axis => outline.max[axis] - outline.min[axis]);
  const tolerance = 1e-6;
  const spans = (area: CrossSection, radius: number, axes: readonly (0 | 1)[]) => {
    if (area.isEmpty()) return;
    const components = area.decompose();
    try {
      const bounds = components.map(part => part.bounds());
      return axes.find(axis => bounds.some(box =>
        box.min[axis] <= outline.min[axis] + radius + tolerance
        && box.max[axis] >= outline.max[axis] - radius - tolerance));
    } finally {
      for (const part of components) if (part !== area) part.delete();
    }
  };
  let axis = spans(floor, 0, PLAN_AXES);
  if (axis === undefined) return;

  // An inward miter offset gives the center positions of a square of this
  // radius on the orthogonal slab, clear of the column faces and cut edges.
  let low = 0, high = Math.min(...span) / 2;
  while (high - low > 0.0025) {
    const radius = (low + high) / 2;
    const inset = floor.offset(-radius, "Miter");
    let across: 0 | 1 | undefined;
    try {
      across = spans(inset, radius, PLAN_AXES);
    } finally {
      if (inset !== floor) inset.delete();
    }
    if (across === undefined) {
      high = radius;
    } else {
      low = radius;
      axis = across;
    }
  }

  // At equal clearance, prefer a crossing that can stay in the middle third.
  const best = low > 0 ? floor.offset(-low, "Miter") : floor;
  try {
    const centerAxis = PLAN_AXES.find(direction => {
      const crosswise = 1 - direction;
      const min = [...outline.min] as Pt, max = [...outline.max] as Pt;
      min[crosswise] += span[crosswise] / baseCarvingRule.centerBandDivisor;
      max[crosswise] -= span[crosswise] / baseCarvingRule.centerBandDivisor;
      const middle = best.intersect([rectangle({ min, max })]);
      try {
        return spans(middle, low, [direction]) !== undefined;
      } finally {
        if (middle !== best) middle.delete();
      }
    });
    return { axis: (centerAxis ?? axis) === 0 ? "X" : "Y", kind: centerAxis === undefined ? "around-cuts" : "center", clearWidth: 2 * low };
  } finally {
    if (best !== floor) best.delete();
  }
}

function isOffsetPlate(plate: OfficePlan["plates"][number]) {
  return plate.role === "working" && plate.id.startsWith("undulating-cut-plate-");
}

// The extension's long edge contains a whole connector edge. Walk the outer
// boundary once so independently rounded extrusions cannot split at the seam.
function joinedCascadeOutline(base: Pt[], extension: Pt[]): Pt[] {
  for (const [i,a] of base.entries()) {
    const b=base[(i+1)%base.length];
    for (const [j,start] of extension.entries()) {
      const end=extension[(j+1)%extension.length];
      const dx=end[0]-start[0], dy=end[1]-start[1], span=Math.hypot(dx,dy);
      if (span<1e-7) continue;
      const station=(p:Pt)=>((p[0]-start[0])*dx+(p[1]-start[1])*dy)/span;
      const onLine=(p:Pt)=>Math.abs((p[0]-start[0])*dy-(p[1]-start[1])*dx)<1e-7*span;
      if (!onLine(a)||!onLine(b)||station(b)<-1e-7||station(a)>span+1e-7||station(a)<=station(b)) continue;
      const detour=[...extension.slice(j+1),...extension.slice(0,j+1)];
      const outline=[...base.slice(0,i+1),...detour,...base.slice(i+1)];
      return outline.filter((p,k)=>{
        const next=outline[(k+1)%outline.length];
        return Math.hypot(next[0]-p[0],next[1]-p[1])>1e-7;
      });
    }
  }
  throw Error("Cascaded workspace extension must share an edge with the central base.");
}

// Insert the neighboring outline's seam vertices before the planar union so
// both sides round to the same segments when Manifold quantizes the contours.
function splitAtSharedVertices(loop:Pt[], other:Pt[]) {
  return loop.flatMap((a,i)=>{
    const b=loop[(i+1)%loop.length], dx=b[0]-a[0], dy=b[1]-a[1], span=Math.hypot(dx,dy);
    const along=(p:Pt)=>((p[0]-a[0])*dx+(p[1]-a[1])*dy)/span;
    const shared=other.filter(p=>Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)<=span*1e-7
      && along(p)>1e-7 && along(p)<span-1e-7).sort((p,q)=>along(p)-along(q));
    return [a,...shared];
  });
}

function joinRearLanding(wasm:ManifoldToplevel, floor:Pt[], rear:Pt[]): Pt[] {
  const section=new wasm.CrossSection([splitAtSharedVertices(floor,rear),splitAtSharedVertices(rear,floor)],"NonZero");
  try {
    const loops=section.toPolygons();
    if(loops.length!==1) throw Error("Cascaded rear landing must form one continuous slab with the base.");
    return loops[0];
  } finally {section.delete();}
}

/** Extrudes a validated office plan. Voids are cut from plates only, so ramps and supports stay intact. */
export function buildOfficeWorkspace(wasm: ManifoldToplevel, plan: OfficePlan, own: (solid: Manifold) => Manifold): OfficeWorkspaceSolids {
  if (!usesTierGuides(plan.typology)) throw Error("Wrong architecture rules module: "+plan.typology);
  const name = plan.typology === "cascaded-terraced-plates" ? "Cascaded Workspace" : "Undulating Workspace";
  const { Manifold } = wasm;
  const roofs = plan.plates.filter((plate) => plate.role === "roof");
  const roof = roofs[0];
  const ground = plan.plates.find(plate => plate.role === "ground");
  const extension = plan.typology === "cascaded-terraced-plates" ? plan.plates.find(p=>p.id==="cascade-workspace-extension") : undefined;
  const infill = plan.typology === "cascaded-terraced-plates" ? plan.plates.find(p=>p.id==="cascade-fork-infill") : undefined;
  const rear = plan.typology === "cascaded-terraced-plates" ? plan.plates.find(p=>p.id==="cascade-rear-extension") : undefined;
  const bodyPlates: Manifold[] = [];
  const groundSolids: Manifold[] = [];
  const columnSolids: Manifold[] = [];
  const offsetSlabs: Manifold[] = [];
  const receiverSolids = new Map<string, Manifold>();
  const tierWalls: { plate: OfficePlan["plates"][number]; solid: Manifold }[] = [];
  const wallPlates: Manifold[] = [];
  const connectors: Manifold[] = [];
  let roofTied = false;
  let roofSolid: Manifold | undefined;
  const cascadeRoofOpenings:Manifold[]=[];
  let basePlateArea: OfficeWorkspaceSolids["basePlateArea"];
  let mainPlateRoute: MainPlateRoute | undefined;
  const footingPads = plan.plates.filter(plate=>plate.role==="ground"&&plate.id.startsWith("base-footing-"));

  const extrude = (polygon: Pt[], zTop: number, thickness: number, additionalLoops: Pt[][] = []) => {
    const loop = ccw(polygon);
    if (loop.length < 3 || Math.abs(signedArea(loop)) < 1e-4) return null;
    const height = Math.max(thickness, 0.05);
    const solid = Manifold.extrude([loop, ...additionalLoops], height).translate([0, 0, zTop - height]);
    if (solid.status() !== "NoError" || solid.isEmpty()) { try { solid.delete(); } catch { /* already released */ } return null; }
    return own(solid);
  };

  for (const plate of plan.plates) {
    if (plate.role === "support" || plate === extension || plate === infill || plate === rear) continue;
    const scoped = plan.voids.filter((hole) => hole.cut && hole.polygon.length >= 3 && hole.roles?.includes(plate.role)
      && (!hole.plateIds || hole.plateIds.includes(plate.id)));
    if (plate === roof && plan.typology === "cascaded-terraced-plates" && scoped.some(hole=>hole.id.startsWith("cascade-roof-cut-"))) {
      // Cut the L-defined outline before extrusion. A 3D subtraction along a
      // shared rail can leave two coincident vertical faces across the opening.
      const cuts=scoped.map(hole=>hole.polygon);
      const outer=splitAtSharedVertices(plate.polygon,cuts.flat());
      const profile=wasm.CrossSection.difference([outer],cuts.map(cut=>splitAtSharedVertices(cut,plate.polygon)));
      try {
        if(profile.isEmpty()) throw Error("Cascaded roof cuts consume the entire roof.");
        cascadeArchitectureRules.wallSeats.checkSolid(plan,plate,profile.toPolygons());
        const slab=own(profile.extrude(plate.thickness));
        roofSolid=own(slab.translate([0,0,plate.zTop-plate.thickness]));
        for(const outline of cuts){
          const prism=own(Manifold.extrude([ccw(outline)],plate.thickness));
          cascadeRoofOpenings.push(own(prism.translate([0,0,plate.zTop-plate.thickness])));
        }
        receiverSolids.set(plate.id,roofSolid);
        bodyPlates.push(roofSolid);
      } finally {profile.delete();}
      continue;
    }
    let polygon = plate.id.startsWith("sill-") ? extendSill(plate) : plate.polygon;
    if (plate === ground) {
      // Replace the three inner connector edges with the filled field perimeter.
      if (infill) polygon=[...polygon.slice(0,3),...infill.polygon.slice(1,-1),...polygon.slice(5)];
      if (extension) polygon=joinedCascadeOutline(polygon,extension.polygon);
      if (rear) polygon=joinRearLanding(wasm,polygon,rear.polygon);
    }
    const floorReturn=plate.cascadeEdgeWall?.floorReturn;
    const fullReturn=floorReturn?.polygons.some(loop=>loop.length===polygon.length &&
      loop.every((p,i)=>p[0]===polygon[i][0] && p[1]===polygon[i][1]));
    let solid = extrude(polygon, plate.zTop, fullReturn ? plate.zTop-floorReturn!.bottom : plate.thickness, plate.undulatingAdditionalLoops);
    if (plate.undulatingWall || plate.cascadeEdgeWall) {
      if (!solid) throw Error(`${name} could not fill wall ${plate.id} between its four L guides.`);
      if(floorReturn && !fullReturn){
        const returns=floorReturn.polygons.map(loop=>{
          const part=extrude(loop,plate.zTop,plate.zTop-floorReturn.bottom);
          if(!part) throw Error(`Cascaded could not close the exterior below ${plate.id}.`);
          return part;
        });
        solid=own(Manifold.union([solid,...returns]));
      }
      tierWalls.push({ plate, solid });
      continue;
    }
    if (isOffsetPlate(plate)) {
      const area = Math.abs(signedArea(polygon)) + (plate.undulatingAdditionalLoops ?? []).reduce((sum, loop) => sum + signedArea(loop), 0);
      const expected = area * plate.thickness;
      if (!solid || Math.abs(solid.volume() - expected) > Math.max(1e-5, expected * 1e-8)) {
        throw Error(`${name} could not form a solid cut-bay plate.`);
      }
      offsetSlabs.push(solid);
      receiverSolids.set(plate.id, solid);
      continue;
    }
    if (!solid) continue;
    // Role-scoped voids (e.g. roof skylights) punch only matching plates.
    if (plate.role === "ground" && scoped.length) {
      // The cut plan uses clockwise inner loops to preserve the slab inside a ring.
      const outlines = scoped.map(hole => hole.polygon);
      const cutter = own(own(Manifold.extrude(outlines,plate.thickness+0.1))
        .translate([0,0,plate.zTop-plate.thickness-0.05]));
      solid = own(solid.subtract(cutter));
      const original = Math.abs(signedArea(plate.polygon));
      const retained = solid.volume()/plate.thickness;
      const areaRule = carvingRuleFor(plan.typology);
      const expected = original-outlines.reduce((sum,outline)=>sum+signedArea(outline),0);
      const pieces = solid.decompose();
      try {
        if (solid.status() !== "NoError" || pieces.length !== 1
          || Math.abs(retained-expected) > original*1e-7
          || !areaRule.acceptsRetained(retained / original, 1e-7)) {
          throw Error(`${name} could not carve a continuous main slab retaining ${areaRule.retainedPercentRange}% of the original area.`);
        }
      } finally {
        for (const piece of pieces) if (piece !== solid) piece.delete();
      }
      basePlateArea = {original,retained,footings:footingPads.length};
    } else {
      for (const hole of scoped) {
        const cutter = extrude(hole.polygon, plate.zTop + 0.05, plate.thickness + 0.1);
        if (cutter) solid = subtract(solid, cutter, own) ?? solid;
      }
    }
    if (plate.role === "wall") wallPlates.push(solid);
    else bodyPlates.push(solid);
    if (plate.role === "ground") {
      groundSolids.push(solid);
      receiverSolids.set(plate.id, solid);
    }
    if (plate.role === "column") columnSolids.push(solid);
    if (plate === roof) roofSolid = solid;
  }

  let field = union(Manifold, bodyPlates, own);
  // Legacy full-height cuts: voids without roles still shaft through the whole assembly.
  const cuts = plan.voids.filter((hole) => hole.cut && hole.polygon.length >= 3 && !hole.roles?.length);
  if (field && cuts.length) {
    const low = Math.min(...plan.plates.map((plate) => plate.zTop - plate.thickness)) - 1;
    const high = Math.max(...plan.plates.map((plate) => plate.zTop)) + 1;
    const shafts = cuts.flatMap((hole) => {
      const shaft = extrude(hole.polygon, high, high - low);
      return shaft ? [shaft] : [];
    });
    const cutter = union(Manifold, shafts, own);
    if (cutter) field = subtract(field, cutter, own);
  }

  for (const plate of plan.plates) {
    if (plate.role !== "support") continue;
    const bottom = plate.zTop - plate.thickness;
    let zTop = plate.zTop;
    if (plate.polygon.some((point) => roofs.some((roof) => pointInPoly(point, roof.polygon)))) {
      zTop = Math.max(zTop, ...roofs.map((roof) => roof.zTop));
      roofTied = true;
    }
    const solid = extrude(plate.polygon, zTop, zTop - bottom);
    if (solid) connectors.push(solid);
  }

  if (!roofTied && roofs.length && plan.plates.some(plate => plate.role === "working" && !isOffsetPlate(plate))) {
    const hosts = plan.plates.filter((plate) => plate.role !== "roof" && plate.role !== "support" && plate.role !== "wall");
    const host = [...hosts].sort((a, b) => b.zTop - a.zTop).find((plate) => {
      const center = centroid(plate.polygon);
      return roofs.some((roof) => pointInPoly(center, roof.polygon)) && !plan.voids.some((hole) => hole.cut && pointInPoly(center, hole.polygon));
    });
    if (host) {
      const center = centroid(host.polygon);
      const top = Math.max(...roofs.map((roof) => roof.zTop));
      const column = extrude(square(center, 0.7), top, top - (host.zTop - host.thickness));
      if (column) connectors.push(column);
    }
  }

  for (const link of plan.links) {
    const ramp = extrudeLink(Manifold, link, own);
    if (ramp) connectors.push(ramp);
  }
  const sillJoin = joinSills(Manifold, plan, own);
  if (sillJoin) connectors.push(sillJoin);

  const form = union(Manifold, [field, ...connectors].filter((solid): solid is Manifold => Boolean(solid)), own);
  const walls = union(Manifold, wallPlates, own);
  const combined = union(Manifold, [form, walls].filter((solid): solid is Manifold => Boolean(solid)), own);
  const columns = plan.plates.filter(plate => plate.role === "column");
  if (columns.length && ground && roof) {
    if (!roofSolid || !groundSolids.length || columnSolids.length !== columns.length) {
      throw Error(`${name} could not form all columns and slabs.`);
    }
    // Columns through an opening have no slab overlap at that elevation.
    // Count only material that actually overlaps, including pads in older plans.
    const lowerSlab = groundSolids.length === 1 ? groundSolids[0] : own(Manifold.union(groundSolids));
    const columnGrid = own(Manifold.union(columnSolids));
    const groundOverlap = own(Manifold.intersection(columnGrid, lowerSlab));
    const roofOverlap = own(Manifold.intersection(columnGrid, roofSolid));
    const expectedRoofOverlap = columns.map(column => {
      const contactDepth = Math.min(roof.zTop, column.zTop)
        - Math.max(roof.zTop - roof.thickness, column.zTop - column.thickness);
      return Math.abs(signedArea(column.polygon)) * contactDepth;
    });
    const roofVolume = expectedRoofOverlap.reduce((total, volume) => total + volume, 0);
    const columnVolume = columns.reduce((total, column) => total + Math.abs(signedArea(column.polygon)) * column.thickness, 0);
    const expectedVolume = lowerSlab.volume() + roofSolid.volume() + columnVolume - groundOverlap.volume() - roofVolume;
    const pieces = combined?.decompose() ?? [];
    try {
      if ((!basePlateArea&&columns.length<4) || pieces.length !== 1 || combined?.status() !== "NoError"
        || [lowerSlab, columnGrid, groundOverlap, roofOverlap].some(solid => solid.status() !== "NoError")
        || expectedRoofOverlap.some(volume => volume <= 0)
        || Math.abs(roofOverlap.volume() - roofVolume) > Math.max(1e-5, roofVolume * 1e-8)
        || Math.abs(combined.volume() - expectedVolume) > Math.max(1e-5, expectedVolume * 1e-8)) {
        throw Error(`${name} could not connect every grid column to the roof and keep the main slab joined.`);
      }
    } finally {
      for (const piece of pieces) if (piece !== combined) piece.delete();
    }
    if (plan.checks.some(check => check.label === "Main plate circulation" && check.status === "pass")) {
      const z = ground.zTop - ground.thickness / 2;
      const slab = groundSolids[0].slice(z), posts = columnGrid.slice(z);
      const risingWalls = tierWalls.filter(({plate}) => plate.undulatingWall?.receivers[0] === ground.id);
      const wallSections = risingWalls.map(({solid}) => solid.slice(ground.zTop + 1e-5));
      const obstructions = wallSections.length ? wasm.CrossSection.union([posts, ...wallSections]) : posts;
      const floor = slab.subtract(obstructions);
      try {
        mainPlateRoute = widestMainPlateRoute(floor, planBounds(ground.polygon));
        if (!mainPlateRoute) throw Error("Final workspace geometry failed the architectural generation ruleset. Main plate circulation could not reach opposite sides around the cuts and columns.");
      } finally {
        for (const section of new Set([floor, obstructions, ...wallSections, posts, slab])) section.delete();
      }
    }
  } else if (plan.plates.length === 2 && roofs.length === 1 && ground) {
    const pieces = combined?.decompose() ?? [];
    try {
      if (pieces.length !== 2 || pieces.some(piece => piece.status() !== "NoError" || piece.volume() <= 0)) {
        throw Error(`${name} could not produce two separate solid plates.`);
      }
    } finally {
      for (const piece of pieces) if (piece !== combined) piece.delete();
    }
  }
  if (offsetSlabs.length) {
    if (!form || !combined) throw Error(`${name} requires the main slab and roof before adding cut-bay plates.`);
    const highestSurface = Math.max(...[...groundSolids, ...offsetSlabs].map(solid => solid.boundingBox().max[2]));
    if (!roofSolid || !roofClearanceRule.accepts(roofSolid.boundingBox().min[2] - highestSurface, 1e-6)) {
      throw Error(`${name} requires at least ${roofClearanceRule.minimum} ft from the highest slab to the roof underside.`);
    }
    for (const panel of tierWalls) {
      const {plate}=panel;
      const edgeWall=plate.cascadeEdgeWall;
      // An oblique terrace can graze the inner face of a thick roof wall even
      // when its seating edge lies on solid roof. Keep the panel below the soffit.
      if(edgeWall?.upperReceiver==="roof") for(const opening of cascadeRoofOpenings){
        const overlap=own(panel.solid.intersect(opening));
        if(overlap.volume()>1e-8) panel.solid=own(panel.solid.subtract(opening));
      }
      const solid=panel.solid;
      const contacts=edgeWall ? [edgeWall.receiver,...(edgeWall.upperReceiver?[edgeWall.upperReceiver]:[])] : plate.undulatingWall!.receivers;
      for (const id of contacts) {
        const receiver = receiverSolids.get(id);
        if (!receiver) throw Error(`Missing receiving plate ${id} for ${plate.id}.`);
        // A flush panel meets the lower slab side face. Probe just across that face
        // for positive contact area without adding a visible ledge to the model.
        const outward=plate.undulatingWall?.outward;
        const probe = outward && id === contacts[0]
          ? own(solid.translate([outward[0] * 1e-5, outward[1] * 1e-5, 0])) : solid;
        const seat = own(probe.intersect(receiver));
        if (seat.status() !== "NoError" || seat.volume() <= 0) {
          throw Error(`Wall ${plate.id} does not meet receiving plate ${id}.`);
        }
      }
    }
    let withPlates = own(Manifold.union([form, ...offsetSlabs, ...tierWalls.map(wall => wall.solid)]));
    if (tierWalls.some(({plate})=>plate.cascadeEdgeWall)) {
      // At coplanar riser/edge joints the boolean can emit disconnected
      // zero-volume sheets. Keep the material components of the assembly.
      const parts=withPlates.decompose();
      try {
        const material=parts.filter(part=>Math.abs(part.volume())>1e-9);
        if(material.length && material.length<parts.length) withPlates=own(Manifold.compose(material));
      } finally { for(const part of parts) part.delete(); }
    }
    const withWalls = walls ? own(Manifold.union([withPlates, walls])) : withPlates;
    if (withWalls.status() !== "NoError" || withWalls.volume() <= combined.volume()) {
      throw Error(`${name} could not include the cut-bay plates in the final form.`);
    }
    if (plan.typology === "cascaded-terraced-plates" && tierWalls.length) {
      const platesOnly = own(Manifold.union([form, ...offsetSlabs]));
      const wallsOnly = own(Manifold.union([...wallPlates, ...tierWalls.map(panel => panel.solid)]));
      if ([platesOnly, wallsOnly].some(part => part.status() !== "NoError" || part.isEmpty())) {
        throw Error("Cascaded could not separate the plates and walls for display.");
      }
      return { form: platesOnly, walls: wallsOnly, combined: withWalls, basePlateArea, mainPlateRoute };
    }
    return { form: withPlates, walls, combined: withWalls, basePlateArea, mainPlateRoute };
  }
  return { form, walls, combined, basePlateArea, mainPlateRoute };
}

function extrudeLink(Manifold: ManifoldToplevel["Manifold"], link: OfficePlan["links"][number], own: (solid: Manifold) => Manifold) {
  const dx = link.to[0] - link.from[0], dy = link.to[1] - link.from[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return null;
  const extra = 0.3, half = link.width / 2, height = Math.max(link.thickness, 0.05);
  const loop: Pt[] = [[-extra, -half], [len + extra, -half], [len + extra, half], [-extra, half]];
  const base = Manifold.extrude([loop], height);
  if (base.status() !== "NoError") { try { base.delete(); } catch { /* already released */ } return null; }
  const warped = base.warp((point) => {
    const t = Math.max(0, Math.min(1, point[0] / len));
    point[2] += link.z0 + (link.z1 - link.z0) * t - height;
  });
  const turned = warped.rotate([0, 0, Math.atan2(dy, dx) * 180 / Math.PI]).translate([link.from[0], link.from[1], 0]);
  if (turned.status() !== "NoError" || turned.isEmpty()) { try { turned.delete(); } catch { /* already released */ } return null; }
  return own(turned);
}

function union(Manifold: ManifoldToplevel["Manifold"], solids: Manifold[], own: (solid: Manifold) => Manifold) {
  const items = solids.filter((solid) => solid && !solid.isEmpty());
  if (!items.length) return null;
  if (items.length === 1) return items[0];
  const merged = Manifold.union(items);
  if (merged.status() !== "NoError" || merged.isEmpty()) { try { merged.delete(); } catch { /* already released */ } return items[0]; }
  return own(merged);
}

function subtract(body: Manifold, cutter: Manifold, own: (solid: Manifold) => Manifold) {
  const cut = body.subtract(cutter);
  if (cut.status() !== "NoError" || cut.isEmpty()) { try { cut.delete(); } catch { /* already released */ } return body; }
  return own(cut);
}

function signedArea(poly: Pt[]) {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    area += p[0] * q[1] - q[0] * p[1];
  }
  return area / 2;
}
function ccw(poly: Pt[]) { return signedArea(poly) >= 0 ? poly : [...poly].reverse(); }
function centroid(poly: Pt[]): Pt {
  const area = signedArea(poly) || 1e-8;
  let x = 0, y = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], cross = p[0] * q[1] - q[0] * p[1];
    x += (p[0] + q[0]) * cross; y += (p[1] + q[1]) * cross;
  }
  return [x / (6 * area), y / (6 * area)];
}
function pointInPoly(p: Pt, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / ((b[1] - a[1]) || 1e-12) + a[0]) inside = !inside;
  }
  return inside;
}
function joinSills(Manifold: ManifoldToplevel["Manifold"], plan: OfficePlan, own: (solid: Manifold) => Manifold) {
  const sillA = plan.plates.find((plate) => plate.id === "sill-a");
  const sillB = plan.plates.find((plate) => plate.id === "sill-b");
  if (!sillA || !sillB) return null;
  const low = sillA.zTop <= sillB.zTop ? sillA : sillB;
  const high = low === sillA ? sillB : sillA;
  const ys = low.polygon.map((point) => point[1]);
  const midY = (Math.min(...ys) + Math.max(...ys)) / 2;
  return extrudeLink(Manifold, {
    id: "sill-join",
    from: [-0.8, midY],
    to: [0.8, midY],
    z0: low.zTop,
    z1: high.zTop,
    width: 3,
    thickness: Math.min(low.thickness, high.thickness, 0.4),
  }, own);
}
function extendSill(plate: OfficePlan["plates"][number]): Pt[] {
  const maxY = Math.max(...plate.polygon.map((point) => point[1]));
  const towardNeighbor = plate.id.endsWith("-b") ? -1 : 1;
  return plate.polygon.map(([x, y]) => {
    const ny = Math.abs(y - maxY) < 0.25 ? y + 0.45 : y;
    const nx = Math.abs(x) < 0.25 ? x + towardNeighbor * 0.45 : x;
    return [nx, ny] as Pt;
  });
}
function square(center: Pt, size: number): Pt[] {
  const half = size / 2;
  return [[center[0] - half, center[1] - half], [center[0] + half, center[1] - half], [center[0] + half, center[1] + half], [center[0] - half, center[1] + half]];
}
