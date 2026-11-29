import type { OfficePlan, Pt } from "./contracts";
import { seededRandom } from "../geometryGenerator";

import { crossingWidth } from "./folded-undulating-crossing";

/** AG-05 owns bay selection, required retained area and circulation preferences. */
export const baseCarvingRule = {
  retainedRange: [0.4, 0.7] as const,
  targetRemoval: 0.35,
  minimumRimTie: 0.05,
  centerBandDivisor: 3,
  get retainedPercentRange() { return this.retainedRange.map(value => 100 * value).join("–"); },
  get title() { return `Carve one continuous main plate and retain ${this.retainedPercentRange}%`; },
  labels: ["Base plate retained area", "Main plate circulation"],
  get requirements() { return [
    `Provide at least one cut bay per manually requested tier with either circulation setting. Choose a seeded group of bays targeting about ${100 * this.targetRemoval}% removal. Merge adjacent cuts, trim eligible edge and footing strips, and remove isolated slab cells around columns. Keep one connected main slab with ${this.retainedPercentRange}% of the original area.`,
    "When Preserve main-plate circulation is enabled, maintain a crossing between opposite sides around cuts and columns. Favor the widest crossing and prefer the middle when widths tie. If the first crossing is narrower than the column L size, compare other bay groups for the same seed. Check the finished route around rising walls as well.",
  ]; },
  plan: planUndulatingBaseCuts,
  selectPlan(build: (score?: ScoreUndulatingCrossing) => OfficePlan, preserveCirculation: boolean, columnSize: number) {
    const first = build();
    if (!preserveCirculation || first.checks.some(check => check.status !== "pass")) return first;
    const width = (plan: OfficePlan) => {
      const ground = plan.plates.find(p => p.id === "ground")!;
      const xs = ground.polygon.map(p => p[0]), ys = ground.polygon.map(p => p[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const local = ([x, y]: Pt): Pt => [x - cx, y - cy];
      const cuts = plan.voids.filter(v => v.cut && v.plateIds?.includes(ground.id)).map(v => v.polygon.map(local));
      const columns = plan.plates.filter(p => p.role === "column").map(p => {
        const x = p.polygon.map(v => v[0] - cx), y = p.polygon.map(v => v[1] - cy);
        return { min: [Math.min(...x), Math.min(...y)] as Pt, max: [Math.max(...x), Math.max(...y)] as Pt };
      });
      return crossingWidth(cuts, columns, (Math.max(...xs) - Math.min(...xs)) / 2);
    };
    const firstWidth = width(first);
    if (!this.needsWiderRoute(firstWidth, columnSize)) return first;
    const candidate = build(crossingWidth);
    return candidate.checks.every(check => check.status === "pass") && this.improvesRoute(width(candidate), firstWidth)
      ? candidate : first;
  },
  removalBudget(original: number) {
    const [min, max] = this.retainedRange;
    return { target: original * this.targetRemoval, minRemoval: original * (1 - max), maxRemoval: original * (1 - min) };
  },
  acceptsRetained(fraction: number, tolerance = 0) {
    const [min, max] = this.retainedRange;
    return fraction >= min - tolerance && fraction <= max + tolerance;
  },
  needsWiderRoute(clearWidth: number, columnSize: number) { return clearWidth < columnSize; },
  improvesRoute(candidate: number, current: number) { return candidate > current + 0.005; },
};

export const UNDULATING_BASE_AREA_RANGE = baseCarvingRule.retainedRange;

type BaseCuts = { outlines:Pt[][]; guideBays:Pt[][]; removed:number; untrimmed?:number; circulation?: "x" | "y" };
type ColumnBounds = { min: Pt; max: Pt };
export type ScoreUndulatingCrossing = (outlines: Pt[][], columns: ColumnBounds[], half: number) => number;
type CutPattern = "clockwise" | "counterclockwise" | "x" | "y" | "interior-x" | "interior-y";

function gridBounds(half:number,count:number,pitch:number,footing:number) {
  const first=-pitch*(count-1)/2;
  const bays=Array.from({length:count-1},(_,i)=>[first+i*pitch+footing,first+(i+1)*pitch-footing]);
  return [-half,...bays.flat(),half];
}

function neighbors(index:number,width:number,height:number) {
  const x=index%width,y=Math.floor(index/width);
  return [x?index-1:-1,x+1<width?index+1:-1,y?index-width:-1,y+1<height?index+width:-1];
}

function slabConnected(mask: Uint8Array, width: number) {
  const start = mask.indexOf(0);
  if (start < 0) return false;
  const seen = mask.slice();
  const queue = new Int32Array(mask.length);
  let end = 1;
  queue[0] = start;
  seen[start] = 1;
  for (let i = 0; i < end; i++) {
    const cell = queue[i], column = cell % width;
    // Visit only cells sharing an edge. A blocked cell is already marked in seen.
    if (column > 0 && !seen[cell - 1]) {
      seen[cell - 1] = 1;
      queue[end++] = cell - 1;
    }
    if (column < width - 1 && !seen[cell + 1]) {
      seen[cell + 1] = 1;
      queue[end++] = cell + 1;
    }
    if (cell >= width && !seen[cell - width]) {
      seen[cell - width] = 1;
      queue[end++] = cell - width;
    }
    if (cell + width < mask.length && !seen[cell + width]) {
      seen[cell + width] = 1;
      queue[end++] = cell + width;
    }
  }
  return !seen.includes(0);
}

function columnCirculation(xs: number[], ys: number[], columns: ColumnBounds[]) {
  // Snap only floating-point noise from rotating the orthogonal plan.
  const snap = (n: number) => Math.round(n * 1e8) / 1e8;
  const axis = (edges: number[], coordinate: 0 | 1) => {
    const base = edges.map(snap);
    const low = base[0], high = base.at(-1)!;
    const clip = (value: number) => Math.max(low, Math.min(high, snap(value)));
    const bounds = columns.map(({ min, max }) => [clip(min[coordinate]), clip(max[coordinate])]);
    const points = [...new Set([...base, ...bounds.flat()])].sort((a, b) => a - b);
    const positions = new Map(points.map((point, index) => [point, index]));
    let parent = 0;
    const bands = points.slice(0, -1).map(point => {
      while (point >= base[parent + 1]) parent++;
      return parent;
    });
    return { bands, ranges: bounds.map(([start, end]) => [positions.get(start)!, positions.get(end)!]) };
  };
  const x = axis(xs, 0), y = axis(ys, 1);
  const width = x.bands.length, height = y.bands.length;
  const obstacles = new Uint8Array(width * height);
  for (const [index, [left, right]] of x.ranges.entries()) {
    const [bottom, top] = y.ranges[index];
    for (let row = bottom; row < top; row++) obstacles.fill(1, row * width + left, row * width + right);
  }
  return (cuts: Uint8Array): BaseCuts["circulation"] => {
    const blocked = obstacles.map((column, index) => column ||
      cuts[y.bands[Math.floor(index / width)] * (xs.length - 1) + x.bands[index % width]]);
    if (!slabConnected(blocked, width)) return;
    const left = y.bands.some((_, row) => blocked[row * width] === 0);
    const right = y.bands.some((_, row) => blocked[row * width + width - 1] === 0);
    if (left && right) return "x";
    const bottom = blocked.subarray(0, width).includes(0);
    const top = blocked.subarray((height - 1) * width).includes(0);
    if (bottom && top) return "y";
  };
}

/** Separate an inset footing from the expendable slab between it and the perimeter. */
function splitRim(bounds:number[],pitch:number,footing:number) {
  const firstCenter=-pitch*(bounds.length-2)/4;
  const innerRim=firstCenter-footing;
  const hasMargin=innerRim>bounds[0]+1e-7;
  const points=hasMargin?[bounds[0],innerRim,...bounds.slice(1,-1),-innerRim,bounds.at(-1)!]:bounds;
  const bands=points.slice(0,-1).map((_,index)=>({
    original:Math.max(0,Math.min(bounds.length-2,index-Number(hasMargin))),
    outsideFootings:hasMargin&&(index===0||index===points.length-2),
  }));
  return {points,bands};
}

/** Trace the outside edges of the selected cells, dropping straight intermediate vertices. */
export function cutOutlines(mask:Uint8Array,xs:number[],ys:number[]) {
  const width=xs.length-1,height=ys.length-1,stride=xs.length;
  type Edge = {to:number;direction:number};
  const edges=new Map<number,Edge[]>();
  const add=(from:number,to:number,direction:number)=>{
    const next=edges.get(from)??[];
    next.push({to,direction});
    edges.set(from,next);
  };
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(!mask[y*width+x])continue;
    const vertex=y*stride+x;
    if(!y||!mask[(y-1)*width+x])add(vertex,vertex+1,0);
    if(x+1===width||!mask[y*width+x+1])add(vertex+1,vertex+1+stride,1);
    if(y+1===height||!mask[(y+1)*width+x])add(vertex+1+stride,vertex+stride,2);
    if(!x||!mask[y*width+x-1])add(vertex+stride,vertex,3);
  }
  const loops:Pt[][]=[];
  while(edges.size){
    const start=edges.keys().next().value!;
    const vertices:number[]=[],directions:number[]=[];
    let at=start;
    do{
      const options=edges.get(at);
      if(!options?.length)throw Error("The Undulating base cut has an open outline.");
      const previous=directions.at(-1);
      // At a point shared by two cutouts, turn left to follow the current perimeter.
      const left=options.findIndex(edge=>previous!==undefined&&edge.direction===(previous+1)%4);
      const [next]=options.splice(Math.max(0,left),1);
      if(!options.length)edges.delete(at);
      vertices.push(at);
      directions.push(next.direction);
      at=next.to;
    }while(at!==start);
    loops.push(vertices.flatMap((vertex,i):Pt[]=>directions[i]!==directions[(i+vertices.length-1)%vertices.length]
      ? [[xs[vertex%stride],ys[Math.floor(vertex/stride)]]]:[]));
  }
  return loops;
}

/** Merge neighboring bays and remove any slab cells isolated around columns. */
export function planUndulatingBaseCuts(
  grid: { nCols: number; nRows: number; spacingX: number; spacingY: number },
  half: number, footing: number, seed?: number,
  circulation?: { columns: ColumnBounds[]; minimumBays?: number; score?: ScoreUndulatingCrossing },
  minimumBays = circulation?.minimumBays ?? 0,
): BaseCuts {
  if(Math.min(grid.spacingX,grid.spacingY)-2*footing<=0.05){
    return {outlines:[],guideBays:[],removed:0};
  }
  const cols=grid.nCols-1,rows=grid.nRows-1;
  const xs=gridBounds(half,grid.nCols,grid.spacingX,footing);
  const ys=gridBounds(half,grid.nRows,grid.spacingY,footing);
  const width=xs.length-1,height=ys.length-1;
  const selected=new Uint8Array(cols*rows);
  const original=4*half*half;
  const bayIndex = (x: number, y: number) =>
    Math.max(0, Math.min(rows - 1, y)) * cols + Math.max(0, Math.min(cols - 1, x));
  // Cells along a bay boundary are cut only when every incident bay is selected.
  // Cache that incidence once for the many trials on dense custom grids.
  const incidentBays = new Int32Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const col=Math.floor(x/2),row=Math.floor(y/2);
    const left=col-(x%2?0:1),bottom=row-(y%2?0:1);
    const start = (y * width + x) * 4;
    incidentBays[start] = bayIndex(left, bottom);
    incidentBays[start + 1] = bayIndex(col, bottom);
    incidentBays[start + 2] = bayIndex(left, row);
    incidentBays[start + 3] = bayIndex(col, row);
  }
  const belongsToCut = (selection: Uint8Array, index: number) => {
    const start = index * 4;
    return selection[incidentBays[start]] && selection[incidentBays[start + 1]]
      && selection[incidentBays[start + 2]] && selection[incidentBays[start + 3]];
  };
  const cellsByPattern = new Map<CutPattern, { index: number; area: number }[]>();
  const eligibleCells = (pattern: CutPattern) => {
    const cached = cellsByPattern.get(pattern);
    if (cached) return cached;
    const cells: { index: number; area: number }[] = [];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const index=y*width+x;
      const footingCell=x%2===0&&y%2===0;
      const onXRim=x===0||x===width-1;
      const onYRim=y===0||y===height-1;
      // At a corner bay, leave one connection from the corner footing along the rim.
      const nearXEnd=x===1||x===width-2;
      const nearYEnd=y===1||y===height-2;
      const sameSide=(x<=1)===(y<=1);
      const keepXRim=sameSide===(pattern==="clockwise");
      const keepStrip=pattern==="x"?onYRim:pattern==="y"?onXRim
        :pattern==="interior-x"?onXRim||onYRim||y%2===0
        :pattern==="interior-y"?onXRim||onYRim||x%2===0
        :(onXRim&&nearYEnd&&keepXRim)||(onYRim&&nearXEnd&&!keepXRim);
      if (!footingCell && !keepStrip) {
        cells.push({ index, area: (xs[x + 1] - xs[x]) * (ys[y + 1] - ys[y]) });
      }
    }
    cellsByPattern.set(pattern, cells);
    return cells;
  };
  const measure = (pattern: CutPattern) => {
    const mask = new Uint8Array(width * height);
    let removed = 0;
    for (const { index, area } of eligibleCells(pattern)) {
      if (!belongsToCut(selected, index)) continue;
      mask[index] = 1;
      removed += area;
    }
    return { mask, removed, connected: slabConnected(mask, width) };
  };
  const { target, minRemoval, maxRemoval } = baseCarvingRule.removalBudget(original);
  const random=seed===undefined?undefined:seededRandom(seed);
  const bays=Array.from({length:cols*rows},(_,i)=>i);
  if (bays.length===1) {
    // An edge notch between the seats keeps all four columns tied through the opposite rim.
    const side=random?Math.floor(random()*4):0;
    const width=Math.min(xs[2]-xs[1],Math.sqrt(target));
    const depth=Math.min(target/width,2*half-baseCarvingRule.minimumRimTie);
    const outline:Pt[]=[[-width/2,-half],[width/2,-half],[width/2,-half+depth],[-width/2,-half+depth]];
    const notch=outline.map(([x,y]):Pt=>[[x,y],[-y,x],[-x,-y],[y,-x]][side] as Pt);
    let route: BaseCuts["circulation"];
    if (circulation) {
      const edges = (axis: 0 | 1) => [...new Set([-half, half, ...notch.map(point => point[axis])])].sort((a, b) => a - b);
      const x = edges(0), y = edges(1);
      const [left, right] = [Math.min(...notch.map(point => point[0])), Math.max(...notch.map(point => point[0]))];
      const [bottom, top] = [Math.min(...notch.map(point => point[1])), Math.max(...notch.map(point => point[1]))];
      const mask = Uint8Array.from(y.slice(0, -1).flatMap((low, row) => x.slice(0, -1)
        .map((start, col) => Number(start >= left && x[col + 1] <= right && low >= bottom && y[row + 1] <= top))));
      route = columnCirculation(x, y, circulation.columns)(mask);
    }
    return {outlines:[notch],guideBays:[notch],removed:width*depth,circulation:route};
  }
  const selectBays=(order:number[],pattern:CutPattern)=>{
    selected.fill(0);
    let accepted=measure(pattern);
    for(const index of order){
      selected[index]=1;
      const trial=measure(pattern);
      if(!trial.connected||trial.removed>maxRemoval){
        selected[index]=0;
        continue;
      }
      if(accepted.removed>=minRemoval&&trial.removed-target>target-accepted.removed){
        selected[index]=0;
        break;
      }
      accepted=trial;
      if(accepted.removed>=target)break;
    }
    return {...accepted,bays:selected.slice()};
  };
  const openRim=random&&random()<0.5?"clockwise":"counterclockwise";
  // If opening the rim isolates a footing, try merging inside the rim along a single axis.
  const patterns:CutPattern[]=openRim==="clockwise"
    ?["clockwise","counterclockwise","x","y","interior-x","interior-y"]
    :["counterclockwise","clockwise","y","x","interior-y","interior-x"];
  let order=[...bays];
  if(random){
    for(let index=order.length-1;index>0;index--){
      const swap=Math.floor(random()*(index+1));
      [order[index],order[swap]]=[order[swap],order[index]];
    }
  }
  let accepted=selectBays(order,openRim);
  for(const pattern of patterns.slice(1)){
    if(accepted.removed>=minRemoval)break;
    const trial=selectBays(order,pattern);
    if(trial.removed>accepted.removed)accepted=trial;
  }
  if(accepted.removed<minRemoval){
    order=bays.sort((a,b)=>(Math.floor(a/cols)-a%cols)-(Math.floor(b/cols)-b%cols)||a-b);
    for(const pattern of patterns){
      const trial=selectBays(order,pattern);
      if(trial.removed>accepted.removed)accepted=trial;
      if(accepted.removed>=minRemoval)break;
    }
  }
  const xBands=splitRim(xs,grid.spacingX,footing),yBands=splitRim(ys,grid.spacingY,footing);
  const cutWidth=xBands.bands.length,cutHeight=yBands.bands.length;
  const checkCirculation = circulation && columnCirculation(xBands.points, yBands.points, circulation.columns);
  const refine=(accepted:ReturnType<typeof selectBays>, trimAll=false)=>{
    const mask=new Uint8Array(cutWidth*cutHeight);
    const previousMask=mask.slice();
    const rimStrips:{index:number;area:number}[]=[],sharedStrips:{index:number;area:number}[]=[];
    const footingCells:{index:number;area:number}[]=[],footingStrips:{index:number;area:number}[]=[];
    let bayArea=0;
    for(const [y,vertical] of yBands.bands.entries())for(const [x,horizontal] of xBands.bands.entries()){
      const index=y*cutWidth+x;
      const i=horizontal.original,j=vertical.original;
      previousMask[index]=accepted.mask[j*width+i];
      const area=(xBands.points[x+1]-xBands.points[x])*(yBands.points[y+1]-yBands.points[y]);
      const footingX=i%2===0&&!horizontal.outsideFootings;
      const footingY=j%2===0&&!vertical.outsideFootings;
      if(footingX&&footingY){
        footingCells.push({index,area});
        continue;
      }
      if(!belongsToCut(accepted.bays,j*width+i))continue;
      if(i%2&&j%2){
        mask[index]=1;
        bayArea+=area;
      }else{
        const touchesRim=x===0||y===0||x===cutWidth-1||y===cutHeight-1;
        (touchesRim?rimStrips:sharedStrips).push({index,area});
        if(footingX||footingY)footingStrips.push({index,area});
      }
    }

    const finishBase=(trial:Uint8Array,cutArea:number)=>{
      const detached=footingCells.filter(({index})=>neighbors(index,cutWidth,cutHeight)
        .every(neighbor=>neighbor<0||trial[neighbor]));
      const main=trial.slice();
      let mainRemoved=cutArea;
      for(const {index,area} of detached){
        main[index]=1;
        mainRemoved+=area;
      }
      return mainRemoved<=maxRemoval&&slabConnected(main,cutWidth)
        ?{main,mainRemoved}:undefined;
    };
    const makeLayout=(cutMask:Uint8Array,removed:number,finished:ReturnType<typeof finishBase>)=>{
      const guideBays=bays.flatMap((index):Pt[][]=>{
        if(!accepted.bays[index])return [];
        const col=index%cols,row=Math.floor(index/cols);
        const left=col===0?-half:xs[2*col+1],right=col===cols-1?half:xs[2*col+2];
        const bottom=row===0?-half:ys[2*row+1],top=row===rows-1?half:ys[2*row+2];
        return [[[left,bottom],[right,bottom],[right,top],[left,top]]];
      });
      const finalMask=finished?.main??cutMask;
      const outlines=cutOutlines(finalMask,xBands.points,yBands.points);
      const untrimmed=footingStrips.filter(({index})=>!finalMask[index]).length;
      return {outlines,guideBays,removed:finished?.mainRemoved??removed,untrimmed,circulation:checkCirculation?.(finalMask)};
    };
    const strips=[...rimStrips,...sharedStrips];
    if(trimAll){
      let removed=bayArea;
      for(const {index,area} of strips){
        mask[index]=1;
        removed+=area;
      }
      const finished=finishBase(mask,removed);
      if(!finished||finished.mainRemoved<minRemoval)return undefined;
      return makeLayout(mask,removed,finished);
    }

    // Open eligible edges while keeping the main slab connected.
    const trim=(trial:Uint8Array,removed:number)=>{
      for(const {index,area} of strips){
        if(trial[index]||removed+area>maxRemoval)continue;
        trial[index]=1;
        if(slabConnected(trial,cutWidth))removed+=area;
        else trial[index]=0;
      }
      return removed;
    };
    let cutMask=mask;
    let removed=trim(cutMask,bayArea);
    if(removed<minRemoval&&accepted.connected&&accepted.removed>removed){
      cutMask=previousMask;
      removed=trim(cutMask,accepted.removed);
    }
    // Trim the remaining narrow ties and discard isolated slab cells around
    // columns while keeping the main slab within its area limit.
    const remainingStrips=footingStrips.filter(({index})=>!cutMask[index]);
    const allTrimmed=cutMask.slice();
    for(const {index} of remainingStrips)allTrimmed[index]=1;
    let finished=finishBase(allTrimmed,remainingStrips.reduce((total,{area})=>total+area,removed));
    if(!finished){
      finished=finishBase(cutMask,removed);
      for(const {index,area} of remainingStrips){
        if(removed+area>maxRemoval)continue;
        cutMask[index]=1;
        const trial=finishBase(cutMask,removed+area);
        if(trial){
          finished=trial;
          removed+=area;
        }else cutMask[index]=0;
      }
    }
    return makeLayout(cutMask,removed,finished);
  };

  const originalLayout=refine(accepted)!;
  const usable=(candidate:BaseCuts|undefined):candidate is BaseCuts=>candidate!==undefined&&candidate.removed>=minRemoval
    &&candidate.removed<=maxRemoval&&!candidate.untrimmed
    &&candidate.guideBays.length >= minimumBays && (!circulation || Boolean(candidate.circulation));
  const score = circulation?.score;
  let preferred = usable(originalLayout) ? originalLayout : undefined;
  if (preferred && !score) return preferred;
  const scoreLayout = (layout: BaseCuts) => circulation?.score?.(layout.outlines, circulation.columns, half) ?? 0;
  let preferredWidth = preferred ? scoreLayout(preferred) : 0;

  // An area-heavy layout can force thin strips to remain. Test smaller bay sets
  // in the same seeded order before rejecting the selected settings.
  const chosen=order.filter(index=>accepted.bays[index]);
  const tryBays=(indices:number[],trimAll=false)=>{
    selected.fill(0);
    for(const index of indices)selected[index]=1;
    return refine({...measure(openRim),bays:selected.slice()},trimAll);
  };
  // Favor a compact group on dense grids so fewer separate strips compete for the area budget.
  const desiredSide=Math.sqrt(target)/grid.spacingX;
  const sideLengths=[Math.round(desiredSide),Math.floor(desiredSide),Math.ceil(desiredSide)+1];
  const spans=[...new Set(sideLengths.map(size=>Math.max(1,Math.min(size,cols,rows))))];
  const scoredBlocks = new Set<string>();
  for(const across of spans)for(const down of spans){
    for(const anchor of order.slice(0,Math.min(order.length,8))){
      const x=Math.min(anchor%cols,cols-across),y=Math.min(Math.floor(anchor/cols),rows-down);
      if (score) {
        const key = `${x}/${y}/${across}/${down}`;
        if (scoredBlocks.has(key)) continue;
        if (preferred && scoredBlocks.size >= 12) return preferred;
        scoredBlocks.add(key);
      }
      const block=Array.from({length:across*down},(_,i)=>(y+Math.floor(i/across))*cols+x+i%across);
      const candidate=tryBays(block,true);
      if (usable(candidate)) {
        if (!score) return candidate;
        const candidateWidth = scoreLayout(candidate);
        if (!preferred || baseCarvingRule.improvesRoute(candidateWidth, preferredWidth)) {
          preferred = candidate;
          preferredWidth = candidateWidth;
        }
      }
    }
  }
  if (preferred) return preferred;
  if(order.length>100)return originalLayout;
  const trials=Math.min(chosen.length,12);
  for(let skip=0;skip<trials&&chosen.length>1;skip++){
    const candidate=tryBays(chosen.filter((_,index)=>index!==skip));
    if(usable(candidate))return candidate;
  }
  for(let keep=chosen.length-1;keep>0;keep--){
    for(let offset=0;offset<Math.min(order.length,12);offset++){
      const candidate=tryBays(order.slice(offset).concat(order.slice(0,offset)).slice(0,keep));
      if(usable(candidate))return candidate;
    }
    if(chosen.length-keep>=8)break;
  }
  return originalLayout;
}
