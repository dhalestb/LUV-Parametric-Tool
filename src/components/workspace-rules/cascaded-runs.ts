import { seededRandom } from "../geometryGenerator";
import type { OfficeField, OfficePlate, Pt } from "./contracts";
import { baseCarvingRule, cutOutlines } from "./folded-undulating-base-cuts";
import { roofClearanceRule } from "./folded-undulating-work-surface.rules";
import { undulatingDimensions } from "./folded-undulating-dimensions";
import { columnGuideRule, GUIDE_CLEARANCE, letterBounds } from "./folded-undulating-guide-rules";
import { openHallColumnGrid } from "./open-hall-workspace";

export const CASCADED = "cascaded-terraced-plates";
export const CASCADED_FIELD = { width: 40, depth: 40, height: 20 };
export function usesTierGuides(typology?: string): typology is typeof CASCADED | "folded-undulating-work-surface" {
  return typology === CASCADED || typology === "folded-undulating-work-surface";
}

// Percent of the original footprint retained by the main plate, in increasing tier spacing.
const areaTargets = [
  { spacing: 1.5, min: 30, max: 50 },
  { spacing: 2, min: 60, max: 70 },
  { spacing: 4, min: 70, max: 80 },
  { spacing: 6, min: 80, max: 85 },
] as const;

type AreaDomain = { min: number; max: number };

export const cascadeCarvingRule = {
  retainedRange: [areaTargets[0].min / 100, areaTargets[areaTargets.length - 1].max / 100] as const,
  tierPreference(spacing: number): AreaDomain {
    const upper = areaTargets.findIndex(target => spacing <= target.spacing);
    if (upper <= 0) {
      const { min, max } = upper === 0 ? areaTargets[0] : areaTargets[areaTargets.length - 1];
      return { min, max };
    }
    const a = areaTargets[upper - 1], b = areaTargets[upper];
    const t = (spacing - a.spacing) / (b.spacing - a.spacing);
    return { min: a.min + t * (b.min - a.min), max: a.max + t * (b.max - a.max) };
  },
  targetDescription(domain: AreaDomain) {
    const min = Number(domain.min.toFixed(2)), max = Number(domain.max.toFixed(2));
    return `Main plate target ${min === max ? min : `${min}–${max}`}% of the original floor area for this grid and tier spacing. Allowed range ${this.retainedPercentRange}%.`;
  },
  get retainedPercentRange() { return this.retainedRange.map(value => 100 * value).join("–"); },
  acceptsRetained: baseCarvingRule.acceptsRetained,
  title: "Carve individual bays from one connected main plate",
  labels: baseCarvingRule.labels,
  get requirements() { return [
    `Remove the footprint of every displaced bay. Retain one continuous main plate covering ${this.retainedPercentRange}% of its original area. When circulation is enabled, verify an unobstructed crossing in the finished geometry.`,
    `Tier preferences are ${areaTargets.map(({ spacing, min, max }) => `${min}–${max}% at ${spacing} ft`).join(", ")}. Interpolate custom spacings between these values and use the nearest endpoint outside them. Fit the target to retained areas found on the selected column grid, counting whole bays and their perimeter overhangs. If the available run layouts miss the preference, target the closest retained area within the allowed range.`,
  ]; },
};

export function carvingRuleFor(typology: string) {
  return typology === CASCADED ? cascadeCarvingRule : baseCarvingRule;
}

// The angled connector and both runs share a footprint. The earlier grid
// generator above measures retained whole bays using its original domains.
export const cascadeConnectorShare = {
  minimum: 0.25,
  preferredMaximum: 0.40,
  constrainedMaximum: cascadeCarvingRule.retainedRange[1],
} as const;

// Auto compares guide-defined floor area before perimeter extensions.
export const cascadeAutoCoverageRatio = 0.85;

export const cascadeSideLandingRule = {
  requirement: "Compare the field-clipped regions outside the rising side, descending side, back edge, rising fork and descending fork, in that order. Keep the first largest region on a tie. Add a side landing only if an outer side wins and clipping it at the line between the two back L tips leaves positive area.",
  select(areas:readonly [number,number,number,number,number]) {
    let largest=0;
    for(let i=1;i<areas.length;i++) if(areas[i]>areas[largest]+1e-8) largest=i;
    return largest===0 || largest===1 ? largest : undefined;
  },
};

export const cascadeBaseAngles = [15, 30, 45, 60, 75];
export const defaultCascadeBaseAngle = "auto";
export const cascadePlatformRule = {
  minimum: 10,
  compactMinimum: 5.25,
  rectangularWidthStep: 0.25,
  widthPresets: [10,12,15] as const,
  gapPresets: [2,4,6] as const,
  customWidthMinimum(field?: Pick<OfficeField,"width"|"depth">) {
    return field?.width===20 && field.depth===20 ? this.compactMinimum : this.minimum;
  },
  fitSizes<T extends {fits:unknown[]}>(field:OfficeField, test:(minWidth:number,minLength:number,fixedWidth?:number)=>T) {
    const width=field.cascadePlatformWidth;
    let result=test(this.minimum,this.minimum,width);
    if(result.fits.length || Math.min(field.width,field.depth)!==20) return result;
    if(field.width===field.depth) return test(this.compactMinimum,this.compactMinimum,width);
    if(width===undefined){
      for(let trial=this.minimum-this.rectangularWidthStep;trial>=this.compactMinimum;trial-=this.rectangularWidthStep){
        result=test(trial,this.minimum,trial);
        if(result.fits.length) break;
      }
    }
    return result;
  },
};

export type CascadeFitScore={excessShare:number;floorArea:number};
/** The trial order, random draw order and treatment of ties reproduce each saved seed. */
export const cascadeFitRule={
  gapRatios:[0.35,0.5,0.75,1,0.2,0.1,0.05,1.5,2,3],
  staggerFactors:[1,0.6,0.3,1.5,0.15],
  turns:[0,15,-15,30,-30,45,-45,60,-60,75,-75,90],
  smallerGaps:[2,1.5,1,0.9,0.75,0.5,0.25,0],
  layout:seedCascadeLayout,
  compare(a:CascadeFitScore,b:CascadeFitScore){
    const share=b.excessShare-a.excessShare;
    if(Math.abs(share)>1e-10) return share;
    const area=a.floorArea-b.floorArea;
    return Math.abs(area)>1e-8?area:0;
  },
  prefers(candidate:CascadeFitScore & {preferenceError:number}, best?:CascadeFitScore & {preferenceError:number}){
    if(!best) return true;
    const rank=this.compare(candidate,best);
    return rank>0 || (rank===0 && candidate.preferenceError<best.preferenceError-1e-9);
  },
  select<T extends CascadeFitScore>(fits:T[],choice:number){
    const best=fits.reduce((a,b)=>this.compare(b,a)>0?b:a);
    const minimumArea=best.floorArea*cascadeAutoCoverageRatio;
    const eligible=fits.filter(f=>f.excessShare<=best.excessShare+1e-10 && f.floorArea>=minimumArea-1e-8);
    return {eligible,footprint:eligible[Math.floor(choice*eligible.length)]};
  },
  tryGaps<T extends {fit:unknown}>(minimumRatio:number,test:(ratios:readonly number[],exactLanding?:boolean)=>T[]){
    let trials=test(this.gapRatios);
    const extra=minimumRatio>0 && !this.gapRatios.includes(minimumRatio);
    if(extra && trials.every(t=>!t.fit)) trials=test([minimumRatio]);
    if(trials.every(t=>!t.fit)) trials=test(extra?[...this.gapRatios,minimumRatio]:this.gapRatios,true);
    return trials;
  },
  get staggerRequirement(){
    return `Use the seed to put the nearer landing at 30–45% of the fork shoulder length and the farther landing another 30–55% beyond it, assigning either run to the near side. Test gap-to-width ratios ${this.gapRatios.join(", ")} with stagger multipliers ${this.staggerFactors.join(", ")} in order. Try the requested gap ratio next if needed, then the exact wall-thickness landing.`;
  },
  splitRequirement:"Test a seeded 40–60% rising share of total run length and the share implied by the requested tier counts, using one for Auto. Rank fits by connector share excess, then floor area. Use the tier-spacing preference to break ties.",
};

function seedCascadeLayout(field: OfficeField, spacing: number) {
  const random=seededRandom(field.undulatingCutSeed??0);
  const preference=cascadeCarvingRule.tierPreference(spacing);
  const [oldMin,oldMax]=cascadeCarvingRule.retainedRange;
  const {minimum:minRetained,preferredMaximum}=cascadeConnectorShare;
  const spacingFraction=(preference.min+(preference.max-preference.min)*random())/100;
  const seededFraction=minRetained+(preferredMaximum-minRetained)*(spacingFraction-oldMin)/(oldMax-oldMin);
  const near=0.30+0.15*random(), far=near+0.30+0.25*random();
  const landings=random()<0.5?[near,far]:[far,near];
  const above=field.undulatingPositiveTiers??1, below=field.undulatingNegativeTiers??1;
  const shares=new Set([0.4+random()*0.2,above/(above+below)]);
  // These turns preserve the field envelope and the fitted area.
  const orientations=field.width===field.depth ? 4 : 2;
  const equivalentTurn=(360/orientations)*Math.floor(random()*orientations);
  return {above,below,landings,shares,seededFraction,equivalentTurn,angleChoice:random()};
}

export const cascadeTierAllocation = {
  requirement: `Measure each run between its landing and terminal L edges before extensions, including saved edge edits. Reserve the manual count on each fixed run and start each Auto run with one tier. Give each additional tier to the eligible Auto run with the greatest length per tier after the addition. A tie goes to the rising run. Divide new stations between surviving L edges. Stop at the minimum tier length or the ${roofClearanceRule.minimum} ft roof-clearance limit.`,
  counts(reaches: number[], minimumLength: number, limit: number, above?: number, below?: number) {
    const counts=[above??1,below??1];
    const capacities=reaches.map(reach=>Math.floor((reach+1e-8)/minimumLength));
    for(let left=limit-counts[0]-counts[1];left>0;left--){
      const choices=[0,1].filter(i=>(i===0?above:below)===undefined && counts[i]<capacities[i]);
      if(!choices.length) break;
      const i=choices.reduce((a,b)=>reaches[a]/(counts[a]+1)>=reaches[b]/(counts[b]+1)?a:b);
      counts[i]++;
    }
    return counts;
  },
};

export const cascadeRunRule = {
  defaultSpacing: 2,
  title: "Build one rising run and one descending run",
  labels: ["Occupied plate tiers"],
  requirements: [
    "Start one run at +1 tier and one at −1 tier on any edges of the connected main plate. Each successive bay shares an edge with the previous bay and steps one tier farther in the same direction.",
    "Reserve at least one bay for the main plate and one whole bay per tier in each run, including perimeter overhangs. Auto fits both runs to the area and roof clearance. A manual count sets the exact number of plates in that run.",
  ],
  plan: planCascadeRuns,
  countError(above?: number, below?: number) {
    if (above === 0 || below === 0) return "Cascaded needs one rising run and one descending run. Enter at least one tier in each direction, or leave the count on Auto.";
  },
  accepts(tiers: number[], plates: OfficePlate[], ground: OfficePlate, walls: OfficePlate[], above: number, below: number) {
    if (above < 1 || below < 1 || tiers.length !== above + below || plates.length !== tiers.length) return false;
    // A shared step wall confirms edge contact between the actual finished plates.
    const joined = new Set(walls.map(wall => wall.undulatingWall!.receivers.join("/")));
    const byTier = new Map(tiers.map((tier, i) => [Math.round(tier), plates[i].id]));
    if (byTier.size !== tiers.length) return false;
    byTier.set(0, ground.id);
    return tiers.every(value => {
      const tier = Math.round(value);
      if (!tier || tier < -below || tier > above || Math.abs(value - tier) > 1e-6) return false;
      const previous = byTier.get(tier - Math.sign(tier)), current = byTier.get(tier);
      return joined.has(previous + "/" + current) || joined.has(current + "/" + previous);
    });
  },
};

function ordered(values: number[]) {
  return [...new Set(values.map(x => Math.round(x * 1e8) / 1e8))].sort((a,b) => a-b);
}

export const cascadeCutRule = {
  defaultGridSpacing: 15,
  title: "Mark one column bay per displaced plate, including perimeter overhangs",
  labels: ["Grid cut L guides"],
  get requirements() { return [
    `Keep a connected set of bays on the main plate, using the column-grid and tier-spacing target within the overall ${cascadeCarvingRule.retainedPercentRange}% range. The seed can place either sign anywhere around that floor.`,
    "Put four corner Ls on each displaced bay. At the perimeter carry the outer bay edge to the field boundary, including corner overhangs. Carve exactly the outlines marked by those groups.",
  ]; },
  outline(bays: Pt[][]): Pt[][] {
    if (!bays.length) return [];
    const tips = bays.flat(), xs = ordered(tips.map(p => p[0])), ys = ordered(tips.map(p => p[1]));
    const width = xs.length - 1, mask = new Uint8Array(width * (ys.length - 1));
    for (const bay of bays) {
      const [left, right] = ordered(bay.map(p => p[0]));
      const [bottom, top] = ordered(bay.map(p => p[1]));
      const x0 = xs.indexOf(left), x1 = xs.indexOf(right);
      for (let y = ys.indexOf(bottom); y < ys.indexOf(top); y++) mask.fill(1, y * width + x0, y * width + x1);
    }
    return cutOutlines(mask, xs, ys);
  },
};

function neighbors(cell: number, cols: number, rows: number) {
  const col = cell % cols, row = Math.floor(cell / cols), result: number[] = [];
  if (col > 0) result.push(cell - 1);
  if (col + 1 < cols) result.push(cell + 1);
  if (row > 0) result.push(cell - cols);
  if (row + 1 < rows) result.push(cell + cols);
  return result;
}

/** Walk every bay once. Pivoting an endpoint changes the route while keeping successive bays edge-adjacent. */
function bayWalk(cols: number, rows: number, random: () => number, mix: boolean) {
  const walk: number[] = [], across = random() < 0.5;
  const width = across ? cols : rows, height = across ? rows : cols;
  const flip = random() < 0.5;
  for (let y = 0; y < height; y++) for (let i = 0; i < width; i++) {
    const x = (y % 2 === 1) !== flip ? width - 1 - i : i;
    walk.push(across ? y * cols + x : x * cols + y);
  }
  if (mix) for (let i = 0; i < Math.min(walk.length * 2, 32); i++) {
    if (random() < 0.5) walk.reverse();
    const options = neighbors(walk[0], cols, rows).filter(cell => cell !== walk[1]);
    if (!options.length) continue;
    const pivot = walk.indexOf(options[Math.floor(random() * options.length)]);
    walk.splice(0, pivot, ...walk.slice(0, pivot).reverse());
  }
  return walk;
}

type Layout = { walk: number[]; start: number; end: number; leftRises: boolean; above: number; below: number;
  crossing?: "x" | "y"; percent: number; areaDistance: number; tieBreaker: number };

function* seededWalks(cols: number, rows: number, random: () => number) {
  for (let attempt = 0; attempt < 12; attempt++) yield bayWalk(cols, rows, random, attempt < 8);
}

const exhaustiveBayLimit = 12;

// Small grids have few distinct connected paths. Inspect them all, including paths
// starting on interior bays. On larger grids use a fixed set independent of the study seed.
function* referenceWalks(cols: number, rows: number): Generator<number[]> {
  if (cols * rows <= exhaustiveBayLimit) {
    const visit = function* (walk: number[], used: number): Generator<number[]> {
      if (walk.length === cols * rows) { yield walk; return; }
      for (const cell of neighbors(walk[walk.length - 1], cols, rows)) {
        if (!(used & (1 << cell))) yield* visit([...walk, cell], used | (1 << cell));
      }
    };
    for (let cell = 0; cell < cols * rows; cell++) yield* visit([cell], 1 << cell);
    return;
  }
  // Include the transposed paths so rotating the same field preserves its target.
  for (const transpose of [false, true]) {
    const random = seededRandom(0);
    for (const walk of seededWalks(transpose ? rows : cols, transpose ? cols : rows, random)) {
      yield transpose ? walk.map(cell => (cell % rows) * cols + Math.floor(cell / rows)) : walk;
    }
  }
}

function scanLayouts(xs: number[], ys: number[], limit: number, field: OfficeField, domain: AreaDomain,
  walks: Iterable<number[]>, random?: () => number) {
  const cols = xs.length - 1, rows = ys.length - 1;
  const totalBays = cols * rows;
  const original = (xs[cols]-xs[0]) * (ys[rows]-ys[0]);
  const midpoint = (domain.min + domain.max) / 2;
  let minHit = Infinity, maxHit = -Infinity;
  let closest: Layout | undefined;
  for (const walk of walks) {
    for (let start = 1; start < Math.min(totalBays - 1, limit); start++) {
      let area = 0, left = false, right = false, bottom = false, top = false;
      for (let end = start + 1; end < totalBays; end++) {
        const cell = walk[end - 1], x = cell % cols, y = Math.floor(cell / cols);
        area += (xs[x+1]-xs[x]) * (ys[y+1]-ys[y]);
        const retained = area / original;
        if (retained > cascadeCarvingRule.retainedRange[1] + 1e-9) break;
        left ||= x === 0; right ||= x === cols - 1; bottom ||= y === 0; top ||= y === rows - 1;
        const crossing = left && right ? "x" : bottom && top ? "y" : undefined;
        if (!cascadeCarvingRule.acceptsRetained(retained, 1e-12) || (field.undulatingPreserveCirculation && !crossing)) continue;
        const first = start, last = totalBays - end;
        if (first + last > limit) continue;
        for (const leftRises of [true, false]) {
          const above = leftRises ? first : last, below = leftRises ? last : first;
          if (field.undulatingPositiveTiers !== undefined && above !== field.undulatingPositiveTiers) continue;
          if (field.undulatingNegativeTiers !== undefined && below !== field.undulatingNegativeTiers) continue;
          const percent = 100 * retained;
          if (percent >= domain.min - 1e-10 && percent <= domain.max + 1e-10) {
            minHit = Math.min(minHit, percent);
            maxHit = Math.max(maxHit, percent);
          }
          const areaDistance = Math.abs(percent - midpoint);
          const tieBreaker = -Math.abs(above - below) + (random?.() ?? 0);
          if (!closest || areaDistance < closest.areaDistance - 1e-10 ||
            (Math.abs(areaDistance - closest.areaDistance) <= 1e-10 && tieBreaker > closest.tieBreaker)) {
            closest = { walk, start, end, leftRises, above, below, crossing, percent, areaDistance, tieBreaker };
          }
        }
      }
    }
    if (random && minHit <= maxHit) break;
  }
  return { closest, minHit, maxHit };
}

export function cascadePlateHalves(field: OfficeField, rotation = 0): Pt {
  const turned = Math.abs(Math.round(rotation / 90)) % 2;
  return [(turned ? field.depth : field.width) / 2 - GUIDE_CLEARANCE,
    (turned ? field.width : field.depth) / 2 - GUIDE_CLEARANCE];
}

export function cascadeColumnGrid(field: OfficeField, halves = cascadePlateHalves(field)) {
  const box = letterBounds();
  const columnWidth = (field.undulatingColumnSize ?? columnGuideRule.defaultSize) * Math.max(box.max.x-box.min.x, box.max.y-box.min.y);
  const grid = openHallColumnGrid(2*halves[0]-columnWidth, 2*halves[1]-columnWidth,
    field.undulatingColumnGridSpacing ?? cascadeCutRule.defaultGridSpacing, false);
  return { grid, halves };
}

function gridTarget(grid: {anchors: Pt[]}, halves: Pt, field: OfficeField) {
  const edges = (axis: 0 | 1) => [-halves[axis], ...ordered(grid.anchors.map(p => p[axis])).slice(1, -1), halves[axis]];
  const xs = edges(0), ys = edges(1), cols = xs.length - 1, rows = ys.length - 1;
  const offset = field.undulatingPlateOffset ?? cascadeRunRule.defaultSpacing;
  const limit = roofClearanceRule.maximumTiers(field.height, offset, undulatingDimensions(field.undulatingDimensions).floorThickness);
  const aboveRequested = field.undulatingPositiveTiers, belowRequested = field.undulatingNegativeTiers;
  const gridName = `${cols} × ${rows} column-bay grid`;
  const minimumSteps = (aboveRequested ?? 1) + (belowRequested ?? 1);
  const countError = cascadeRunRule.countError(aboveRequested, belowRequested);
  if (countError) return { error: countError, tierError: true };
  if (cols * rows < 3) {
    return { error: `The ${gridName} has ${cols*rows} ${cols*rows === 1 ? "bay" : "bays"}. Cascaded needs at least 3 bays to keep one main bay, one rising bay and one descending bay. Reduce the column spacing or enlarge the footprint.` };
  }
  if (cols * rows < minimumSteps + 1) {
    return { error: `The ${gridName} has ${cols*rows} bays. These tier counts need at least ${minimumSteps + 1}, including one for the main plate. Reduce the counts, use Auto, or choose a finer grid.`, tierError: true };
  }
  if (minimumSteps > limit) {
    return { error: `This height and tier spacing fit ${limit} total steps with ${roofClearanceRule.minimum} ft of roof clearance. Both runs need at least ${minimumSteps} steps in total at these settings. Reduce the tier spacing or increase the field height.`, tierError: true };
  }
  const areas = xs.slice(1).flatMap((x, i) => ys.slice(1).map((y, j) => (x-xs[i]) * (y-ys[j]))).sort((a,b)=>b-a);
  const original = 4 * halves[0] * halves[1];
  const maxSteps = Math.min(limit, (aboveRequested ?? limit) + (belowRequested ?? limit), areas.length - 1);
  const minRetained = 1 - areas.slice(0,maxSteps).reduce((sum,a)=>sum+a,0) / original;
  const maxRetained = 1 - areas.slice(-minimumSteps).reduce((sum,a)=>sum+a,0) / original;
  if (minRetained > cascadeCarvingRule.retainedRange[1] + 1e-10) {
    return { error: `On this ${gridName}, up to ${maxSteps} whole bays can be displaced at these settings. Even the largest leave at least ${Number((100*minRetained).toFixed(2))}% on the main plate. Cascaded requires ${cascadeCarvingRule.retainedPercentRange}%. Adjust the grid or allow more steps within the available height.` };
  }
  if (maxRetained < cascadeCarvingRule.retainedRange[0] - 1e-10) {
    return { error: `The ${gridName} can retain at most ${Number((100*maxRetained).toFixed(2))}% after displacing ${minimumSteps} bays. Cascaded requires ${cascadeCarvingRule.retainedPercentRange}%. Reduce the tier counts or choose a finer grid.` };
  }
  const preference = cascadeCarvingRule.tierPreference(offset);
  const { closest, minHit, maxHit } = scanLayouts(xs, ys, limit, field, preference, referenceWalks(cols, rows));
  const noLayout = `No pair of single runs fits this ${gridName} at these settings while retaining ${cascadeCarvingRule.retainedPercentRange}% on one connected main plate. Adjust the grid or tier settings.`;
  if (!closest && cols * rows <= exhaustiveBayLimit) return { error: noLayout };
  // If the bounded reference search on a larger grid finds no witness, leave all
  // possible whole-bay shares available to the study's own seeded paths.
  const target = minHit <= maxHit ? { min: minHit, max: maxHit }
    : closest ? { min: closest.percent, max: closest.percent }
    : { min: 100*Math.max(cascadeCarvingRule.retainedRange[0], minRetained),
        max: 100*Math.min(cascadeCarvingRule.retainedRange[1], maxRetained) };
  return { target, xs, ys, limit, closest, noLayout };
}

export function cascadeTargetForField(field: OfficeField) {
  const { grid, halves } = cascadeColumnGrid(field);
  const { target, error, tierError } = gridTarget(grid, halves, field);
  return { target, error, tierError };
}

function planCascadeRuns(grid: {anchors: Pt[]}, halves: Pt, field: OfficeField, rotation: number) {
  const prepared = gridTarget(grid, halves, field);
  const guideBays: Pt[][] = [], assignedTiers: number[] = [];
  const result = {guideBays, assignedTiers, outlines: [] as Pt[][], removed: 0, above: 0, below: 0,
    circulation: undefined as "x" | "y" | undefined, error: prepared.error, target: prepared.target};
  if (!prepared.target) return result;
  const { xs, ys, limit, target } = prepared;
  const cols = xs.length - 1, rows = ys.length - 1;
  const random = seededRandom(field.undulatingCutSeed ?? 0);
  const seeded = scanLayouts(xs, ys, limit, field, target, seededWalks(cols, rows, random), random);
  const layout = seeded.minHit <= seeded.maxHit ? seeded.closest : prepared.closest ?? seeded.closest;
  if (!layout) {
    result.error = prepared.noLayout;
    return result;
  }
  const {walk, start, end, leftRises, above, below} = layout;
  result.above = above; result.below = below;
  const quarterTurn = Math.abs(Math.round(rotation / 90)) % 2;
  result.circulation = quarterTurn && layout.crossing ? (layout.crossing === "x" ? "y" : "x") : layout.crossing;
  const addRun = (cells: number[], sign: number) => {
    cells.forEach((cell, index) => {
      const x = cell % cols, y = Math.floor(cell / cols);
      guideBays.push([[xs[x],ys[y]],[xs[x+1],ys[y]],[xs[x+1],ys[y+1]],[xs[x],ys[y+1]]]);
      assignedTiers.push(sign * (index + 1));
      result.removed += (xs[x+1]-xs[x]) * (ys[y+1]-ys[y]);
    });
  };
  addRun(walk.slice(0,start).reverse(), leftRises ? 1 : -1);
  addRun(walk.slice(end), leftRises ? -1 : 1);
  result.outlines = cascadeCutRule.outline(guideBays);
  return result;
}
