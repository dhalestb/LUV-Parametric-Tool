"use client";
import {evaluationLocalStorage} from './evaluationStorage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ImportedObj, UnitName, UpAxisMode } from '../lattice/types';
import { resolvedUp, UNIT_TO_FEET } from '../lattice/types';
import { gatheringAreaScore } from './v4/gatheringMetrics';
import type { V4Context } from './v4/evaluateV4';
import type { RegionReconstruction } from './v4/architecturalRegions';
import { regionDiagnosticSvg } from './v4/architecturalRegionDiagnostics';
import { validateVerification, evaluateFloors, architecturalFloor, restoreReview, type SpatialVerification, type RegionReview } from './v4/spatialVerification';
import { createSpatialReview } from './v4/spatialReviewFactory';
import sourceReview from './v4/sourceReviewIndex.json';
import type { DescriptorResult } from './objDescriptorAnalysis';
import { geometryHash, verifiedResult, reviewKey } from './v4/verifiedCentralizedResult';
import { createRefinedReview, loadRefinedReview, refinedCentralizedResult, refinedReviewKey, validateRefinedRoutes } from './v4/refinedCentralized';
import type { RefinementContext } from './v4/refinedEvaluations';
import { REFINED_REVIEW_GEOMETRY_VERSION } from './descriptorVersion';
type Item = {
    ctx: V4Context;
    reconstruction: RegionReconstruction;
    review: SpatialVerification;
    refinement?: RefinementContext;
};
export default function CentralizedVerification({ meshes, unit, upAxisMode, slotIdFor, onApply, refined = false, reviewRequest, initialPublished }: {
    refined?: boolean;
    initialPublished?: SpatialVerification;
    reviewRequest?: { meshId: string; floorFeet?: number } | null;
    meshes: ImportedObj[];
    unit: UnitName;
    upAxisMode: UpAxisMode;
    slotIdFor?: (meshId: string) => string | undefined;
    onApply: (id: string, result: DescriptorResult) => boolean;
}) {
    const [items, setItems] = useState<Item[]>([]), [active, setActive] = useState(0), [regionId, setRegionId] = useState(0), [connection, setConnection] = useState(0), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [diagnostics, setDiagnostics] = useState(false);
    const [target, setTarget] = useState(0), [routeText, setRouteText] = useState('');
    const details = useRef<HTMLDetailsElement>(null);
    const appliedRequest = useRef<typeof reviewRequest>(null);
    function firstRegion(review?: SpatialVerification, floorFeet?: number) {
        const regions = review?.regions.filter(region => floorFeet === undefined || architecturalFloor(region) === floorFeet) ?? [];
        return regions.find(region => region.role === "gathering")?.id ?? regions.find(region => region.role === "candidate")?.id ?? regions[0]?.id ?? 0;
    }
    useEffect(() => { setItems([]); }, [meshes, unit, upAxisMode]);
    const item = items[active], review = item?.review, region = review?.regions.find(r => r.id === regionId), floors = review ? evaluateFloors(review) : [], scores = floors.flatMap(f=>f.destinations), selected = scores.find(s => s.region.id === regionId);
    const storage = (r: SpatialVerification) => refined ? refinedReviewKey(r.filename, r.geometryHash) : reviewKey(r.filename, r.geometryHash);
    const resultFor = (entry: Item, r: SpatialVerification) => entry.refinement ? refinedCentralizedResult(entry.refinement, r) : verifiedResult(r, entry.ctx);
    const selectedFloor = region ? architecturalFloor(region) : undefined;
    const focalResult = useMemo(() => item?.refinement ? refinedCentralizedResult(item.refinement, item.review) : undefined, [item]);
    const focalFloors = focalResult?.floorResults;
    const sourceModel = refined ? undefined : sourceReview.find(model => model.geometryHash === review?.geometryHash);
    const evidence = sourceModel?.regions.find(r => r.id === regionId);
    function edit(update: (r: SpatialVerification) => SpatialVerification) { if (!item)
        return; try {
        const next = update(structuredClone(item.review));
        if (next.regions.some((r,i)=>JSON.stringify(r)!==JSON.stringify(item.review.regions[i])) || JSON.stringify(next.connections)!==JSON.stringify(item.review.connections)) {
            const touched = new Set<number>();
            const mark = (id:number) => { for (const source of [next,item.review]) { const r=source.regions.find(r=>r.id===id); if(r) touched.add(architecturalFloor(r)); } };
            next.regions.forEach((r,i)=>{if(JSON.stringify(r)!==JSON.stringify(item.review.regions[i]))mark(r.id);});
            for (const [i,c] of next.connections.entries()) if(JSON.stringify(c)!==JSON.stringify(item.review.connections[i])) {
                const a=next.regions.find(r=>r.id===c.from), b=next.regions.find(r=>r.id===c.to);
                if(a && b && architecturalFloor(a)===architecturalFloor(b)) mark(a.id);
            }
            next.confirmedFloors=(next.confirmedFloors??[]).filter(f=>!touched.has(f));
        }
        next.updatedAt = new Date().toISOString();
        validateVerification(next, next.geometryHash, item.review.regions);
        if (refined) validateRefinedRoutes(next, item.ctx);
        evaluationLocalStorage.setItem(storage(next), JSON.stringify(next,(key,value)=>key==='usablePatch'?undefined:value));
        setItems(old => old.map((x, i) => i === active ? { ...x, review: next } : x));
        onApply(next.sourceId, resultFor(item, next));
        setMessage('Saved spatial review on this computer. Export a copy for transfer.');
    }
    catch (e) {
        setMessage(String(e));
    } }
    const load = useCallback(async (meshId?: string, floorFeet?: number) => {
        setBusy(true);
        setMessage('');
        try {
            const { buildV4Context } = await import('./v4/evaluateV4');
            const { centralizedContext } = await import('./v4/centralizedContext');
            const { reconstructArchitecturalRegions } = await import('./v4/architecturalRegions');
            const next: Item[] = [];
            const notices: string[] = [];
            for (const mesh of meshes.filter(mesh => !meshId || mesh.id === meshId)) {
                await new Promise(resolve => setTimeout(resolve, 0));
                const up = resolvedUp(mesh.upAxis, upAxisMode), hash = await geometryHash(mesh, up, unit);
                const source = { positions: mesh.positions, faces: mesh.faces, up, unitScale: UNIT_TO_FEET[unit] };
                const slotId = slotIdFor?.(mesh.id);
                if (refined) {
                    const { buildRefinementContext } = await import('./v4/refinedEvaluations');
                    const refinement = buildRefinementContext(source, mesh.id, slotId?.startsWith("L") ? undefined : slotId);
                    let review;
                    try {
                        review = await loadRefinedReview(refinement, mesh, up, unit, slotId);
                    } catch (error) {
                        const geometryHash = hash + ':' + (slotId ?? 'unassigned') + ':' + REFINED_REVIEW_GEOMETRY_VERSION + (slotId?.startsWith("L") ? ":all-floors" : "");
                        review = createRefinedReview(refinement, { geometryHash, sourceId: mesh.id, filename: mesh.filename, unit, up });
                        notices.push(mesh.filename + ': candidate annotations require review. ' + String(error));
                    }
                    next.push({ ctx: refinement.ctx, reconstruction: refinement.reconstruction, review, refinement });
                    continue;
                }
                const ctx = centralizedContext(buildV4Context(source, mesh.id, { lobbySlotId: slotId })), reconstruction = reconstructArchitecturalRegions(ctx, { enabled: true })!;
                let review = initialPublished?.geometryHash===hash && initialPublished.sourceId===mesh.id
                    ? structuredClone(initialPublished)
                    : await createSpatialReview(ctx, reconstruction, { hash, id: mesh.id, filename: mesh.filename, unit, up });
                const saved = evaluationLocalStorage.getItem(reviewKey(review.filename, review.geometryHash)) ?? evaluationLocalStorage.getItem(`luv-spatial-review:v3:${review.filename}:${review.geometryHash}`) ?? evaluationLocalStorage.getItem(`luv-spatial-review:${review.filename}:${review.geometryHash}`) ?? evaluationLocalStorage.getItem(`luv-spatial-review:${review.filename}`);
                if (saved) {
                    try {
                        review = { ...restoreReview(JSON.parse(saved), review), sourceId: mesh.id };
                    }
                    catch {
                        notices.push(`${mesh.filename}: previous annotations retained but not applied because geometry/settings changed.`);
                    }
                }
                next.push({ ctx, reconstruction, review });
            }
            setItems(next);
            setActive(0);
            setRegionId(firstRegion(next[0]?.review, floorFeet));
            setConnection(0);
            setMessage(notices.join(' '));
        }
        catch (e) {
            setMessage(String(e));
        }
        finally {
            setBusy(false);
        }
    }, [meshes, refined, slotIdFor, unit, upAxisMode, initialPublished]);
    useEffect(() => {
        if (!refined || !reviewRequest || appliedRequest.current === reviewRequest) return;
        appliedRequest.current = reviewRequest;
        if (details.current) {
            details.current.open = true;
            details.current.scrollIntoView({ block: "start" });
        }
        void load(reviewRequest.meshId, reviewRequest.floorFeet);
    }, [load, refined, reviewRequest]);

    function saveFile() { if (!review)
        return; const url = URL.createObjectURL(new Blob([JSON.stringify(review,(key,value)=>key==='usablePatch'?undefined:value,2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = review.filename + '.spatial-review.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    function apply() {
        if (!review || !item)
            return;
        const applied = onApply(review.sourceId, resultFor(item, review));
        setMessage(applied ? 'Applied the floor results and building comparison status.' : 'Analyze the models first, then apply this verified result.');
    }
    const changeRegion = (field: keyof RegionReview, value: unknown) => edit(r => ({ ...r, coverageConfirmed: false, regions: r.regions.map(x => x.id === regionId ? { ...x, [field]: value } : x) }));
    return <details ref={details} className="rounded border p-3 text-sm">
    <summary>Centralized · verify regions and circulation</summary>
    {refined ? <p>Review each source-bounded proposal and its approaches. Classify the remaining verified floor. Candidate points = 20 × A/(A+200 ft²) + 20 × A/F + 40 × min(B/4, 1) + 20 × R.</p> : <>
    <p><a className="underline" href="/evaluations-50e47fa/centralized-source-review/index.html" target="_blank" rel="noreferrer">Open the nine annotated source reviews and historical comparison matrix</a></p>
    <p>Gathering measures the largest continuous source-supported footprint with at least 7 ft of local headroom. Points = 40 × area / (area + 200 ft²). Confirm the use of each space; mark circulation-only regions as transitions. Percentages use the measured usable area of the assigned floor and are provisional until occupancy is reviewed.</p>
    <p>Floor assignments start from broad platforms at least seven feet apart. Use the architectural floor elevation field to group split-level regions or separate another storey. Centralized uses only routes on the assigned floor.</p>
    <p>Select measured regions in the plan and 3D views, classify their use, then review each connection. Gold indicates the selected region, not yet a verified gathering destination.</p></>}
    <button disabled={busy || !meshes.length} onClick={() => void load()}>{busy ? 'Reading model geometry…' : 'Load spatial review'}</button>
    <p role="status">{message}</p>{review && item && <>
  <label>Model <select aria-label="Spatial review model" value={active} onChange={e => { const n = Number(e.target.value); setActive(n); setRegionId(firstRegion(items[n].review)); setConnection(0); }}>{items.map((x, i) => <option key={x.review.sourceId} value={i}>{x.review.filename}</option>)}</select>
        </label>
  {refined && floors.length > 0 && <label>Floor plan <select aria-label="Centralized floor plan" value={selectedFloor ?? ""} onChange={e => { setRegionId(firstRegion(review, Number(e.target.value))); setConnection(0); }}>
    {floors.map(floor => <option key={floor.level} value={floor.level}>{floor.level.toFixed(2)} ft · {focalFloors?.find(item => item.level === floor.level)?.status ?? "Floor review"}</option>)}
  </select></label>}
  <label>Region <select aria-label="Spatial review region" value={regionId} onChange={e => setRegionId(Number(e.target.value))}>{review.regions.filter(r => !refined || selectedFloor === architecturalFloor(r)).map(r => <option key={r.id} value={r.id}>R{r.id} · z {r.levelFeet.toFixed(2)}′ · {r.area.toFixed(1)} ft² · {r.role}</option>)}</select>
        </label>
  {sourceModel && <section className="grid gap-2 rounded border p-3">
    <p>Measured locations in this source geometry</p>
    <div className="flex flex-wrap gap-2">{sourceModel.regions.map(r => <button type="button" key={r.id} onClick={() => setRegionId(r.id)}>R{r.id} · {r.z.toFixed(2)} ft</button>)}</div>
    {evidence && <><p>Reference geometry at {evidence.z.toFixed(2)} ft</p><p>{evidence.support.toFixed(1)} ft² of source floor · {evidence.clear.toFixed(1)} ft² with 7 ft of headroom · {evidence.width.toFixed(2)} ft inscribed diameter (diagnostic only)</p>
    <a className="underline" href={'/evaluations-50e47fa/centralized-source-review/index.html#'+evidence.anchor} target="_blank" rel="noreferrer">Inspect this footprint, obstructions and tested crossings</a></>}
  </section>}
  <label>
        <input type="checkbox" checked={diagnostics} onChange={e => setDiagnostics(e.target.checked)}/> All spatial diagnostics</label>
  <div className="grid grid-cols-2 gap-2">{[false, true].map(isometric => {
    const showFocalEvidence = refined && !diagnostics;
    const diagram = regionDiagnosticSvg(item.ctx, item.reconstruction, {
      isometric,
      levelId: isometric ? undefined : refined
        ? item.ctx.field.samples[region?.sampleIds[0] ?? -1]?.levelId
        : item.reconstruction.regions.find(r => r.id === regionId)?.levelId,
      selectedRegion: diagnostics || showFocalEvidence ? undefined : regionId,
      reviewRegions: refined ? review.regions : undefined,
      confirmedPrimary: refined ? floors.filter(f => f.complete && f.primary).map(f => f.primary!.region.id) : undefined,
      centralizedFloors: showFocalEvidence ? focalFloors : undefined,
      reviewRoutes: showFocalEvidence ? undefined : review.connections.filter(c => c.state === 'connected' && (c.from === regionId || c.to === regionId)).map(c => c.path),
    });
    const label = isometric ? 'all investigated floors in isometric' : `floor plan at ${selectedFloor?.toFixed(2) ?? 'unknown'} ft`;
    return <img key={String(isometric)} alt={`${review.filename} ${showFocalEvidence ? label : `${isometric ? '3D' : 'plan'} selected region R${regionId}`}`} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(diagram)}`}/>;
  })}</div>
  {region && <fieldset className="grid gap-2 border p-3">
            <legend>R{region.id} · floor {architecturalFloor(region).toFixed(2)} ft · {region.area.toFixed(1)} ft²</legend>
            <label>Use <select aria-label="Region use" value={region.role} onChange={e => changeRegion('role', e.target.value)}>{['unknown', 'candidate', 'occupied', 'gathering', 'transition', 'excluded'].filter(v => !refined || region.focalEligible || !['candidate', 'gathering'].includes(v)).map(v => <option key={v}>{v}</option>)}</select>
            </label>{(['floorFeet', 'clearHeight'] as const).map(k => <label key={k}>{({ area: 'Usable area', floorFeet: 'Architectural floor elevation (assign the same value to regions on one floor)', clearHeight: 'Clear height', width: 'Unobstructed width' })[k]} (ft) <input type="number" step="0.1" disabled={refined} value={(k==='floorFeet'?architecturalFloor(region):region[k]) ?? ''} onChange={e => changeRegion(k, e.target.value === '' ? null : Number(e.target.value))}/>
                </label>)}<label>
            <input type="checkbox" disabled={refined} checked={region.openSky} onChange={e => changeRegion('openSky', e.target.checked)}/> Open to sky</label>
            <label>Review / correction evidence <input value={region.note} onChange={e => changeRegion('note', e.target.value)}/>
            </label>
            </fieldset>}
  <fieldset>
        <legend>Proposed connections (each requires confirmation)</legend>
        <select aria-label="Connection to review" value={connection} onChange={e => setConnection(Number(e.target.value))}>{review.connections.map((c, i) => <option key={i} value={i}>R{c.from} → R{c.to} · {c.type} · {c.state}</option>)}</select>{review.connections[connection] && <>
            <p>{review.connections[connection].note}</p>
            <label>Connection review evidence <input value={review.connections[connection].note} onChange={e => edit(r => ({ ...r, coverageConfirmed: false, connections: r.connections.map((c, i) => i === connection ? { ...c, note: e.target.value } : c) }))}/>
            </label>
            <p>Route coordinates: {review.connections[connection].path.map(p => p.map(n => n.toFixed(2)).join(',')).join(' → ')}</p>
            <button onClick={() => setRegionId(review.connections[connection].from)}>Locate first region</button>
            <button onClick={() => setRegionId(review.connections[connection].to)}>Locate second region</button>
            <select aria-label="Connection status" value={review.connections[connection].state} onChange={e => edit(r => ({ ...r, coverageConfirmed: false, connections: r.connections.map((c, i) => i === connection ? { ...c, state: e.target.value as 'unknown' | 'connected' | 'separated' } : c) }))}>{['unknown', 'connected', 'separated'].map(v => <option key={v}>{v}</option>)}</select>
            <select aria-label="Connection type" value={review.connections[connection].type} onChange={e => edit(r => ({ ...r, coverageConfirmed: false, connections: r.connections.map((c, i) => i === connection ? { ...c, type: e.target.value as 'doorway' | 'passage' | 'stair' | 'ramp' } : c) }))}>{['doorway', 'passage', 'stair', 'ramp'].map(v => <option key={v}>{v}</option>)}</select>
            </>}</fieldset>
  <fieldset>
        <legend>Add a missing relationship from selected R{regionId}</legend>
        <label>Other region <select value={target} onChange={e => setTarget(Number(e.target.value))}>{review.regions.map(r => <option key={r.id} value={r.id}>R{r.id}</option>)}</select>
        </label>
        <label>Route waypoints in model feet, Z up (x,y,z; x,y,z) <input value={routeText} onChange={e => setRouteText(e.target.value)}/>
        </label>
        <button onClick={() => { try {
            if (target === regionId)
                throw new Error('Select two different regions.');
            const path = routeText.trim() ? routeText.split(';').map(v => v.split(',').map(Number) as [
                number,
                number,
                number
            ]) : [];
            if (path.some(p => p.length !== 3 || p.some(v => !Number.isFinite(v)) || !item.ctx.field.samples.some(s => Math.hypot(...s.position.map((v, i) => v - p[i])) <= 1.5)))
                throw new Error('Each waypoint must lie within 1.5 ft of a measured source floor sample.');
            if (path.length && (path.length < 2 || ![regionId, target].every((id, i) => review.regions.find(r => r.id === id)!.boundaryCells.some(p => Math.hypot(...p.map((v, j) => v - path[i === 0 ? 0 : path.length - 1][j])) <= 1.5))))
                throw new Error('Route endpoints must lie in the selected regions.');
            edit(r => ({ ...r, coverageConfirmed: false, connections: [...r.connections, { from: regionId, to: target, state: 'unknown', type: 'passage', path, note: 'User-proposed source-aligned route; review its status and type.' }] }));
            setConnection(review.connections.length);
        }
        catch (e) {
            setMessage(String(e));
        } }}>Add relationship for review</button>
        <p>Leave waypoints blank to record a separated or unknown relationship. Connected routes require at least two source-aligned points.</p>
        </fieldset>
  <label>
        <input type="checkbox" aria-label="Confirm selected floor review" checked={!!region && Boolean(review.confirmedFloors?.includes(architecturalFloor(region)) || review.coverageConfirmed)} onChange={e=>region && edit(r=>({...r,coverageConfirmed:false,confirmedFloors:[...(r.confirmedFloors??[]).filter(z=>z!==architecturalFloor(region)),...(e.target.checked?[architecturalFloor(region)]:[])]}))}/> I reviewed the occupied regions and local circulation on the selected floor.</label>
  {focalResult ? <><p>Building score: {focalResult.available ? focalResult.absoluteScore.toFixed(2) : "Pending"}. Each reviewed occupiable floor contributes equally. A reviewed floor without a destination contributes zero.</p>
    <ul>{focalFloors?.map(f => <li key={f.level}>Floor {f.level.toFixed(2)} ft · {f.score?.toFixed(2) ?? f.status}</li>)}</ul></> : <><p>Building score: {floors.some(f=>f.score!==null) && floors.every(f=>f.complete) ? (floors.reduce((n,f)=>n+(f.score??0),0)/floors.filter(f=>f.score!==null).length).toFixed(1) : 'Pending'}. Each scored floor contributes equally through its primary destination. Reviewed floors without a destination are excluded. An unfinished floor keeps the building comparison pending.</p>
  <ul>{floors.map(f=><li key={f.level}>Floor {f.level} ft · {f.score?.toFixed(1) ?? (f.complete?'No qualifying destination':'Pending review')}{f.complete && f.primary && <> · Primary R{f.primary.region.id} · Secondary {f.secondary.map(d=>'R'+d.region.id+' ('+d.score!.toFixed(1)+')').join(', ')||'none'}</>}</li>)}</ul></>}
  <p>{selected?.metrics ? `Selected destination contributions: gathering ${(selected.metrics.suitability * (refined ? 20 : 40)).toFixed(1)}/${refined ? 20 : 40}${refined ? " · floor share " + ((selected.areaPercent ?? 0) * .2).toFixed(1) + "/20" : ""} · convergence ${(selected.metrics.convergence * 40).toFixed(1)}/40 · accessibility ${selected.metrics.reachability === null ? 'unknown' : (selected.metrics.reachability * 20).toFixed(1) + '/20'} · total ${selected.score === null ? 'pending verification' : selected.score.toFixed(1)}` : 'Select and confirm a gathering region to calculate its contributions.'}</p>
        <p>{selected?.reasons.join(' ')}</p>
        <ul>{scores.map(s => <li key={s.region.id}>
            <button onClick={() => setRegionId(s.region.id)}>R{s.region.id} · {s.region.area.toFixed(1)} ft² · {s.areaPercent?.toFixed(1) ?? "—"}% of {s.floorArea.toFixed(1)} ft²{!refined && <> · {gatheringAreaScore(s.region.area).toFixed(1)}/100 area score</>}</button>: {s.score === null ? 'pending — ' + s.reasons.join(' ') : s.score.toFixed(1) + '/100'}</li>)}</ul>
        <button onClick={apply}>Apply verified Centralized result</button>
        <button onClick={saveFile}>Export spatial metadata</button>
        <label>Import metadata <input type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f)
            return; try {
            const imported = restoreReview(JSON.parse(await f.text()), review);
            edit(() => ({ ...imported, sourceId: review.sourceId, filename: review.filename, unit: review.unit, up: review.up }));
        }
        catch (err) {
            setMessage(String(err));
        } }}/>
        </label>
 </>}</details>;
}
