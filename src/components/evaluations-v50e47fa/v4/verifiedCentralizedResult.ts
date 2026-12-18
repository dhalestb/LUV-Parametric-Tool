import {evaluationLocalStorage} from '../evaluationStorage';
import { REFINED_REVIEW_METHOD } from '../descriptorVersion';
import type { DescriptorResult } from '../objDescriptorAnalysis';
import type { ImportedObj, UnitName, UpAxis } from '../../lattice/types';
import { UNIT_TO_FEET } from '../../lattice/types';
import type { V4Context } from './evaluateV4';
import { PALETTE, patchLayer, polylineLayer, squarePatch } from './evidence';
import type { RegionReview, ConnectionReview } from './spatialVerification';
import type { Vec3 } from './geometry';
import { evaluateFloors, VERIFIED_CENTRALIZED_VERSION, restoreReview, type SpatialVerification } from './spatialVerification';
import { createSpatialReview } from './spatialReviewFactory';
export function pendingCentralized(reason = 'Review gathering use, clear width and circulation in Centralized spatial verification.'): DescriptorResult {
    return { id: 'centralized', name: 'Centralized', version: VERIFIED_CENTRALIZED_VERSION, available: false, absoluteScore: NaN, score: 0, components: [], unavailableReason: reason };
}
export function directedApproaches(connections: ConnectionReview[], target: RegionReview, regions: Map<number, RegionReview>, state: "unknown" | "connected") {
    const paths: Vec3[][] = [];
    const distance = (point: Vec3, region: RegionReview) => region.boundaryCells.reduce((best, p) =>
        Math.min(best, Math.hypot(point[0]-p[0], point[1]-p[1], point[2]-p[2])), Infinity);
    for (const connection of connections) {
        if (connection.state !== state || (connection.from !== target.id && connection.to !== target.id)) continue;
        const other = regions.get(connection.from === target.id ? connection.to : connection.from);
        if (!other || other.role === "excluded") continue;
        if (state === "unknown" && connections.some(c => c.state !== "unknown" &&
            Math.min(c.from,c.to) === Math.min(connection.from,connection.to) &&
            Math.max(c.from,c.to) === Math.max(connection.from,connection.to))) continue;
        const path = connection.path.filter((p,i,line) => !i || p.some((value,axis) => value !== line[i-1][axis]));
        if (path.length < 2) continue;
        const a = path[0], b = path[path.length-1];
        const forward = [distance(a,other), distance(b,target)];
        const reverse = [distance(b,other), distance(a,target)];
        const forwardCost = forward.every(value => value <= 1.5) ? forward[0]+forward[1] : Infinity;
        const reverseCost = reverse.every(value => value <= 1.5) ? reverse[0]+reverse[1] : Infinity;
        if (forwardCost === reverseCost) continue;
        paths.push(forwardCost < reverseCost ? path : path.reverse());
    }
    return paths;
}

export function approachLayer(paths: Vec3[][], proposed: boolean, components: string[]) {
    const layer = polylineLayer({ id: proposed ? "ce-proposed-approaches" : "ce-approaches",
        label: proposed ? "Potential same-floor approaches · unscored" : "Verified approaches toward the focal space",
        color: PALETTE.cyan, status: proposed ? "potential" : "verified", lineStyle: proposed ? "dashed" : "solid", components }, paths);
    return { ...layer, arrows: layer.polylines?.map(path => ({ a: path[path.length-2], b: path[path.length-1] })) };
}

export function verifiedResult(review: SpatialVerification, ctx: V4Context, floors = evaluateFloors(review)): DescriptorResult {
    const scored = floors.filter(f => f.score !== null);
    const floorResults = floors.map(f => ({level:f.level,candidates:f.destinations.map(d=>({region:d.region.id,area:d.region.area,percent:d.areaPercent,levelUsableArea:d.floorArea,patch:d.region.usablePatch,
        focalStatus: d.region.role === "gathering" && f.complete && d.approaches > 0 ? "confirmed" as const :
            d.region.focalEligible ? "proposed" as const : "unverified" as const })), score:f.score, primary:f.complete ? f.primary?.region.id : undefined,
        secondary:f.complete ? f.secondary.map(d=>d.region.id) : [], status:f.complete ? (f.primary ? 'Scored' : 'No gathering destination') : 'Pending floor review'}));
    const ready = scored.length > 0 && floors.every(f => f.complete);
    const regions = new Map(review.regions.map(region => [region.id, region]));
    const proposals = floors.flatMap(floor => floor.destinations.filter(d => d.region.focalEligible && !floor.complete)
        .flatMap(d => directedApproaches(floor.connections, d.region, regions, "unknown")));
    const pendingRoutes = floors.flatMap(floor => floor.destinations.filter(d => d.region.focalEligible && !floor.complete)
        .flatMap(d => directedApproaches(floor.connections, d.region, regions, "connected")));
    const proposalLayer = approachLayer(proposals, true, []);
    if (!scored.length) return {...pendingCentralized(review.method === REFINED_REVIEW_METHOD && floors.length && floors.every(f => f.complete) ? 'Reviewed floors have no confirmed focal gathering destination.' : 'Confirm gathering use, occupancy and approaches on each architectural floor.'), version: review.method, floorResults,
        evidence: { descriptorId: "centralized", version: review.method, sourceId: review.sourceId, sourceHash: ctx.mesh?.sourceHash ?? review.geometryHash,
            coordinateSystem: "spec-feet-z-up", units: "ft", validity: "potential-relationship", components: [],
            layers: [proposalLayer, approachLayer(pendingRoutes, false, [])].filter(layer => layer.total > 0), measurements: {}, notes: [] } };
    const winners = scored.map(f => f.primary!);
    const mean = (numbers:number[]) => numbers.reduce((a,b)=>a+b,0)/numbers.length;
    const total = mean(scored.map(f=>f.score!));
    const refined = review.method === REFINED_REVIEW_METHOD;
    const names = refined ? ['Primary Gathering Spaces', 'Share of Verified Floor', 'Circulation Convergence', 'Accessibility']
        : ['Primary Gathering Spaces', 'Circulation Convergence', 'Accessibility'];
    const values = [mean(winners.map(d=>d.metrics!.suitability)),
        ...(refined ? [mean(winners.map(d=>(d.areaPercent ?? 0) / 100))] : []),
        mean(winners.map(d=>d.metrics!.convergence)), mean(winners.map(d=>d.metrics!.reachability!))];
    const weights = refined ? [.2,.2,.4,.2] : [.4,.4,.2];
    const formulas = ['A / (A + 200 ft²)', ...(refined ? ['clamp(A / F_floor)'] : []),
        'min(independent corridor branches/4,1)', 'verified reachable origin area / occupied origin area'];
    const routes = [...scored.flatMap(floor => directedApproaches(floor.connections, floor.primary!.region, regions, "connected")), ...pendingRoutes];
    const components = names.map((name, i) => ({ name, value: values[i] * 100, weight: weights[i], raw: values[i], contribution: values[i] * weights[i] * 100, status: 'measured' as const }));
    return { id: 'centralized', name: 'Centralized', floorResults, score: ready ? Math.round(total) : 0, absoluteScore: ready ? total : NaN, available: ready, unavailableReason: ready ? undefined : "Other floors await review. Completed floor scores are available.", version: review.method, components, evidence: { descriptorId: 'centralized', version: review.method, sourceId: review.sourceId, sourceHash: ctx.mesh.sourceHash, coordinateSystem: 'spec-feet-z-up', units: 'ft', validity: 'architectural-proxy', components: names.map((name, i) => ({ name, intent: 'User-reviewed architectural evidence', formula: formulas[i], units: 'ratio', normalization: '0–1', weight: weights[i], raw: values[i], precise: values[i] * 100, status: 'measured', layerIds: ['ce-gathering', 'ce-approaches'] })), layers: [patchLayer({ id: 'ce-gathering', label: 'Confirmed gathering destination', color: PALETTE.gold, status: 'measured', components: names }, winners.filter(d => d.approaches > 0).flatMap(d => d.region.usablePatch ? [d.region.usablePatch] : d.region.boundaryCells.map(p => squarePatch(p, ctx.field.sampleFeet)))), approachLayer(routes, false, names), proposalLayer].filter(layer => layer.total > 0), measurements: { gatheringStatus: 'Primary gatherings by architectural floor', gatheringRationale: 'Equal mean of floor primary scores; reviewed floors without a qualifying destination are listed separately.', metadataHash: review.geometryHash }, notes: ['Architectural review supplied by user; geometric reachability does not certify accessibility compliance.'] } };
}
export async function geometryHash(mesh: ImportedObj, up: UpAxis, unit: UnitName) {
    const bytes = new TextEncoder().encode(JSON.stringify({ positions: Array.from(mesh.positions), faces: mesh.faces.map(f => f.vertices), up, scale: UNIT_TO_FEET[unit] }));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
export function reviewKey(name: string, hash: string) { return 'luv-spatial-review:v4:' + name + ':' + hash; }
export async function savedCentralizedResult(mesh: ImportedObj, up: UpAxis, unit: UnitName, slotId?: string): Promise<DescriptorResult> {
    const hash = await geometryHash(mesh, up, unit);
    const saved = evaluationLocalStorage.getItem(reviewKey(mesh.filename, hash)) ?? evaluationLocalStorage.getItem('luv-spatial-review:v3:'+mesh.filename+':'+hash) ?? evaluationLocalStorage.getItem('luv-spatial-review:'+mesh.filename+':'+hash);
    try {
        const { buildV4Context } = await import('./evaluateV4');
        const { centralizedContext } = await import('./centralizedContext');
        const { reconstructArchitecturalRegions } = await import('./architecturalRegions');
        const ctx = centralizedContext(buildV4Context({ positions: mesh.positions, faces: mesh.faces, up, unitScale: UNIT_TO_FEET[unit] }, mesh.id, { lobbySlotId: slotId }));
        const reconstruction = reconstructArchitecturalRegions(ctx, { enabled: true })!;
        const reference = await createSpatialReview(ctx, reconstruction, { hash, id: mesh.id, filename: mesh.filename, unit, up });
        const review = saved ? restoreReview(JSON.parse(saved),reference) : reference;
        return verifiedResult({ ...review, sourceId: mesh.id, filename: mesh.filename }, ctx);
    }
    catch (error) {
        return pendingCentralized('Saved spatial review requires attention. ' + String(error));
    }
}
