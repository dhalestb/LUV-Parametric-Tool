import type { RegionReconstruction } from "./architecturalRegions";
import type { V4Context } from "./evaluateV4";
import type { Vec3 } from "./geometry";
import { atHeight, cell, distance, sampleArea, topology } from "./refinementFloor";
import type { FloorSample } from "./surfaces";

export type FocalCandidate = {
  id: number;
  region: number;
  level: number;
  area: number;
  floorArea: number;
  coreArea: number;
  aspect: number;
  center: Vec3;
  reason: string;
  samples: FloorSample[];
};

/** Find supported gathering cores with a verified opening or a meaningful narrowing. */
export function focalCandidates(ctx: V4Context, floor: FloorSample[], reconstruction: RegionReconstruction) {
  const ids=new Set(floor.map(s=>s.id)), groups=reconstruction.regions, regionOf=new Map<number, number>(), levelArea=new Map<number, number>();
  for(const s of floor)levelArea.set(s.levelId,(levelArea.get(s.levelId)??0)+s.area);
  const candidates: Omit<FocalCandidate, 'id'>[] = [];
  const unbounded: Omit<FocalCandidate, 'id'>[] = [];
  for(const region of groups){
    const cells=region.sampleIds.filter(id=>ids.has(id)).map(id=>ctx.field.samples[id]);
    for(const s of cells)regionOf.set(s.id,region.id);
    const regionArea=sampleArea(cells);
    if(regionArea<100)continue;
    const plan=topology(cells,ctx.grid), step=ctx.field.sampleFeet;
    const radius=Math.ceil(4/step), offsets: [number, number][] = [];
    for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
      if(Math.hypot(dx,dy)*step<=4)offsets.push([dx,dy]);
    }
    const cores=cells.filter(s=>offsets.every(([dx,dy])=>
      (plan.byCell.get(cell(s.levelId,s.ix+dx,s.iy+dy))??[]).some(n=>
        Math.abs(n.position[2]-s.position[2])<=0.35 && ctx.grid.segmentClear(atHeight(s.position, 3),atHeight(n.position, 3)))));
    const jamb=reconstruction.movementConnections.some(c=>(c.from===region.id||c.to===region.id)&&c.type==='opening'&&c.status==='verified');
    const claimed=new Set<number>();
    const clusters=topology(cores,ctx.grid).groups.sort((a,b)=>sampleArea(b)-sampleArea(a));
    for(const cluster of clusters){
      const footprint=cluster.filter(s=>!claimed.has(s.id)), seen=new Set(footprint.map(s=>s.id));
      if(!footprint.length)continue;
      const depth=footprint.map(()=>0);
      for(let i=0;i<footprint.length;i++){
        if(depth[i]>=Math.floor(3/step))continue;
        for(const n of plan.adjacent(footprint[i])){
          if(seen.has(n.id)||claimed.has(n.id))continue;
          seen.add(n.id);footprint.push(n);depth.push(depth[i]+1);
        }
      }
      const a=sampleArea(footprint);
      if(a<100)continue;
      const centroid=[0,1].map(i=>footprint.reduce((n,s)=>n+s.position[i]*s.area,0)/a);
      let xx=0,yy=0,xy=0;
      for(const s of footprint){
        const x=s.position[0]-centroid[0], y=s.position[1]-centroid[1];
        xx+=x*x*s.area;yy+=y*y*s.area;xy+=x*y*s.area;
      }
      const t=0.5*Math.atan2(2*xy,xx-yy);
      const axes=[[Math.cos(t),Math.sin(t)],[-Math.sin(t),Math.cos(t)]];
      const widths=axes.map(([x,y])=>{
        let min = Infinity, max = -Infinity;
        for (const s of footprint) {
          const projection = s.position[0] * x + s.position[1] * y;
          min = Math.min(min, projection);
          max = Math.max(max, projection);
        }
        return max - min + step;
      });
      const aspect=Math.max(...widths)/Math.min(...widths);
      if(aspect>3)continue;
      const center=[...footprint].sort((a,b)=>
        Math.hypot(a.position[0]-centroid[0],a.position[1]-centroid[1])-
        Math.hypot(b.position[0]-centroid[0],b.position[1]-centroid[1])||a.id-b.id)[0];
      const fArea=levelArea.get(center.levelId) ?? 0;
      // Discard the boundary rind left by erosion. A rectangular hall can
      // lose many boundary cells without having a spatial narrowing.
      const footprintGrid=new Set(footprint.map(s=>cell(s.levelId,s.ix,s.iy)));
      const radius=Math.ceil(2/step);
      const outside=cells.filter(s=>{
        for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
          if(Math.hypot(dx,dy)*step<=2&&footprintGrid.has(cell(s.levelId,s.ix+dx,s.iy+dy)))return false;
        }
        return true;
      });
      const distinctTail=topology(outside,ctx.grid).groups.some(g=>sampleArea(g)>=16);
      const narrowing=a<=0.8*regionArea&&distinctTail;
      const item={region:region.id,level:center.levelId,area:a,floorArea:fArea,coreArea:sampleArea(cluster),
        aspect,center:center.position,reason:jamb?'source jamb boundary':narrowing?'width-core narrowing':'undifferentiated width core',samples:footprint};
      if((jamb||narrowing)&&a<=0.85*fArea){
        candidates.push(item);
        footprint.forEach(s=>claimed.add(s.id));
      }else unbounded.push(item);
    }
  }
  return {candidates:candidates.sort((a,b)=>b.area-a.area||a.region-b.region).map((c,i)=>({...c,id:i+1})),
    unbounded,regionOf};
}

/** Check source support and clear geometry across a two-foot walking strip. */
export function verifiedWalkingPlan(ctx: V4Context, floor: FloorSample[]) {
  const plan=topology(floor), cache=new Map<string, boolean>();
  function supportAt(x: number,y: number,z: number){
    const hits=ctx.grid.verticalIntersections(x,y);
    return hits.some((h,i)=>Math.abs(h.z-z)<=0.35+1e-6 && Math.abs(h.normalZ)>=0.68 && hits[i+1] &&
      hits[i+1].z-h.z>=7-1e-6);
  }
  function walk(a: FloorSample,b: FloorSample){
    const k=a.id<b.id?a.id+':'+b.id:b.id+':'+a.id;
    const cached = cache.get(k);
    if (cached !== undefined) return cached;
    const [dx,dy]=[b.position[0]-a.position[0],b.position[1]-a.position[1]], len=Math.hypot(dx,dy);
    const shift=(p: Vec3,w: number): Vec3 => [p[0]-dy/len*w,p[1]+dx/len*w,p[2]];
    const pass=[-1,0,1].every(w=>{
      const a0=shift(a.position,w), b0=shift(b.position,w);
      return [0,0.5,1].every(t=>supportAt(a0[0]+(b0[0]-a0[0])*t,a0[1]+(b0[1]-a0[1])*t,a0[2]+(b0[2]-a0[2])*t)) &&
        [1.5,3,5.5].every(h=>ctx.grid.segmentClear(atHeight(a0,h),atHeight(b0,h)));
    });
    cache.set(k,pass);return pass;
  }
  return { neighbors: (sample: FloorSample) => plan.adjacent(sample).filter(next => walk(sample, next)) };
}

/** Trace local approaches without assuming exterior or cross-level access. */
export function auditedApproaches(plan: ReturnType<typeof verifiedWalkingPlan>, candidates: FocalCandidate[]) {
  const allFocal=new Set(candidates.flatMap(c=>c.samples.map(s=>s.id)));
  return candidates.map(c=>{
    const contacts=new Map<number, { inside: FloorSample; outside: FloorSample }>();
    for(const s of c.samples)for(const n of plan.neighbors(s)){
      if(!allFocal.has(n.id)&&!contacts.has(n.id))contacts.set(n.id,{inside:s,outside:n});
    }
    const assigned = new Set<number>();
    const witnessed: Vec3[][] = [];
    let integrated: Vec3[] | undefined;
    let incomplete = false;
    for(const root of contacts.values()){
      const start=root.outside;
      if(assigned.has(start.id))continue;
      const queue=[start], prev=new Map<number, FloorSample | null>([[start.id,null]]), lengths=new Map([[start.id,0]]);
      let end: FloorSample | undefined;
      for(let i=0;i<queue.length;i++){
        if(i>=4000){incomplete=true;break;}
        const s=queue[i];assigned.add(s.id);
        if(!end && contacts.has(s.id) && distance(s.position,start.position)>=3 && (lengths.get(s.id) ?? 0)>=3)end=s;
        for(const n of plan.neighbors(s)){
          if(!allFocal.has(n.id)&&!prev.has(n.id)){
            prev.set(n.id,s);lengths.set(n.id,(lengths.get(s.id) ?? 0)+distance(n.position,s.position));queue.push(n);
          }
        }
      }
      const trace=(finish: FloorSample) => {
        const route=[finish];
        let previous = prev.get(finish.id);
        while (previous) {
          route.push(previous);
          previous = prev.get(previous.id);
        }
        return [root.inside.position,...route.reverse().map(s=>s.position)];
      };
      const routeEnd=queue.find(s=>(lengths.get(s.id) ?? 0)>=3);
      if (routeEnd) witnessed.push(trace(routeEnd));
      const endContact = end && contacts.get(end.id);
      if (end && endContact && !integrated) integrated = [...trace(end), endContact.inside.position];
    }
    return {id:c.id,contacts:contacts.size,routeBranches:witnessed.length,incomplete,
      status:integrated?'integrated':witnessed.length?'source-checked local approach':'unverified',
      path: integrated ?? witnessed[0] ?? [], branches: witnessed};
  });
}

export function verifiedCirculationCoverage(plan: ReturnType<typeof verifiedWalkingPlan>, floor: FloorSample[],
  regionOf: Map<number, number>, reconstruction: RegionReconstruction) {
  const seen = new Set<number>();
  const largestByLevel = new Map<number, FloorSample[]>();
  const linked: FloorSample[] = [];
  const openings = reconstruction.movementConnections.filter(edge => edge.type === "opening" && edge.status === "verified");
  const verifiedInterfaces = new Set<number>();
  for (const seed of floor) {
    if (seen.has(seed.id)) continue;
    const queue = [seed];
    const regions = new Map<number, number>();
    seen.add(seed.id);
    for (let i = 0; i < queue.length; i++) {
      const sample = queue[i];
      const region = regionOf.get(sample.id);
      if (region !== undefined) regions.set(region, (regions.get(region) ?? 0) + sample.area);
      for (const next of plan.neighbors(sample)) {
        if (seen.has(next.id)) continue;
        seen.add(next.id);
        queue.push(next);
      }
    }
    const area = sampleArea(queue);
    if (area < 16 || !queue.some(s => distance(s.position, seed.position) >= 3)) continue;
    if (area > sampleArea(largestByLevel.get(seed.levelId) ?? [])) largestByLevel.set(seed.levelId, queue);
    const byInterface = new Set<number>();
    for (const edge of openings) {
      if ((regions.get(edge.from) ?? 0) < 16 || (regions.get(edge.to) ?? 0) < 16) continue;
      // Both regions occur in the same source-checked component. Also verify
      // that the component actually crosses the sampled opening itself.
      const crossing = queue.some(s => regionOf.get(s.id) === edge.from && distance(s.position, edge.location) <= 3
        && plan.neighbors(s).some(n => regionOf.get(n.id) === edge.to));
      if (!crossing) continue;
      verifiedInterfaces.add(edge.id);
      byInterface.add(edge.from);
      byInterface.add(edge.to);
    }
    linked.push(...queue.filter(s => byInterface.has(regionOf.get(s.id) ?? -1)));
  }
  const connected = [...largestByLevel.values()].flat();
  return { connected, linked, verifiedInterfaces: verifiedInterfaces.size };
}
