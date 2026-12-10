'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Model } from './AnalysisScene';
import CampusScene, { type Controls } from './CampusScene';
import { campusRoot, getData, displayModes, combinedGlb, download, type Display, type Building, type Pose, type Route, type Site, type Totals, type Evaluation, type Plate } from './campusData';
import CampusReview from './CampusReview';
import './campus.css';
const n = (x: number | null | undefined, d = 0) => x == null ? 'Pending' : x.toLocaleString('en-US', {
  maximumFractionDigits: d
});
const codes = ['openVolume', 'visuallyConnected', 'circulationActivated', 'verticallyIntegrated', 'centralized'];
const measurements = [['dominant', 'Continuous qualifying floor', 'ft²'], ['air', 'Clear volume in the strongest field', 'ft³'], ['sight', 'Clear eye-level rays', '%'], ['walk', 'Connected floor', 'ft²'], ['approaches', 'Reached gathering footprints', ''], ['doubleArea', 'Covered double-height footprint', 'ft²'], ['doubleAir', 'Covered double-height volume', 'ft³']];
type Physical = {
  covered: number;
  clearAir: number;
  doubleArea: number;
  doubleVolume: number;
  rays: number;
  clearRays: number;
};
type WholeCampus = {
  buildings: {
    name: string;
    accounting: Record<string, number>;
    exterior: {
      covered: number;
      open: number;
      restricted: number;
    }[];
    physical: Physical;
  }[];
  combined: Physical;
};
type Collection = {
  bs: Building[];
  site: Site;
  totals: Totals[];
  evaluations: Evaluation[];
  plates: Plate[];
  whole: WholeCampus;
};
type Saved = {
  poses: Pose[];
  routes: Route[];
};
const storage = 'architectural-articulation/production-2b/v1/cameras';
const tabs = ['Model', 'Drawings', 'Floor areas', 'Descriptor review', 'Development record'];
function readSaved(): Saved {
  const s = JSON.parse(localStorage.getItem(storage) ?? '{"poses":[],"routes":[]}');
  if (!Array.isArray(s.poses) || !Array.isArray(s.routes)) throw Error('Stored camera format is unavailable');
  return s;
}
export default function Campus({
  models
}: {
  models: Model[];
}) {
  const [data, setData] = useState<Collection | null>(null),
    [message, setMessage] = useState('Loading architectural models…'),
    [error, setError] = useState(''),
    [tab, setTab] = useState('Model');
  const [building, setBuilding] = useState('Both'),
    [room, setRoom] = useState(''),
    [mode, setMode] = useState<Display>('Materials'),
    [landscape, setLandscape] = useState(true),
    [context, setContext] = useState(false);
  const [routeId, setRoute] = useState('A · Waterfront approach'),
    [speed, setSpeed] = useState(4),
    [fov, setFov] = useState(48),
    [saved, setSaved] = useState<Saved>({
      poses: [],
      routes: []
    }),
    [cameraName, setCameraName] = useState(''),
    [poseId, setPoseId] = useState(''),
    [plate, setPlate] = useState('Campus-landscape.png'),
    [evidence, setEvidence] = useState('N001-forum');
  const queue = useRef<Route[]>([]),
    api = useRef<Controls | null>(null),
    ready = useCallback((s: string) => setMessage(s), []);
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal;
    (async () => {
      const [bs, site, totals, evaluations, plates, whole] = await Promise.all([Promise.all(['Northern', 'Southern'].map(s => getData<Building>(s + '.json', signal))), getData<Site>('Site.json', signal), getData<Totals[]>('Schedule.json', signal), Promise.all(['Northern', 'Southern'].map(s => getData<Evaluation[]>(s + '-evaluations.json', signal))), getData<Plate[]>('Drawings.json', signal), getData<WholeCampus>('Whole-campus.json', signal)]);
      if (!signal.aborted) setData({
        bs,
        site,
        totals,
        evaluations: evaluations.flat(),
        plates,
        whole
      });
    })().catch(e => {
      if (!signal.aborted) setError(String(e));
    });
    try {
      setSaved(readSaved());
    } catch (e) {
      setMessage(String(e));
    }
    return () => controller.abort();
  }, []);
  const routes = useMemo(() => data ? [...data.site.aerial.slice(0, 1), ...data.bs.flatMap(b => b.paths.filter(p => p.points.length >= 2 && p.length! >= 6)), data.site.route, ...data.site.aerial.slice(1), ...saved.routes] : [], [data, saved.routes]);
  const save = (s: Saved) => {
    try {
      localStorage.setItem(storage, JSON.stringify(s));
      setSaved(s);
      return true;
    } catch (e) {
      setMessage('Camera storage unavailable. ' + String(e));
      return false;
    }
  };
  function place(r: Route, paused: boolean, sequence = false) {
    if (!sequence) queue.current = [];
    if (r.kind === 'cinematic' || r.space === 'Exchange court') setContext(true);
    setTab('Model');
    setRoom('');
    if (r.space) {
      const b = data?.bs.find(b => b.rooms.some(s => s.id === r.space));
      setBuilding(b ? b.name.split(' ')[0] : 'Both');
    } else setBuilding('Both');
    setMode('Materials');
    setLandscape(true);
    setRoute(r.name);
    setTimeout(() => api.current?.play(r, paused), 140);
  }
  const route = routes.find(x => x.name === routeId),
    active = data?.bs.filter(b => building === 'Both' || b.name.startsWith(building)) ?? [],
    allRooms = active.flatMap(b => b.rooms),
    shown = allRooms.find(s => s.id === room),
    evaluation = data?.evaluations.find(e => e.id === evidence),
    focus = data?.bs.flatMap(b => b.rooms).find(r => r.id === evidence),
    original = focus?.alternatives?.find(v => v.id === focus.selected);
  const supplied = useMemo(() => {
    if (!data) return [];
    const selected = [data.site.aerial[0], data.site.route, ...data.bs.flatMap(b => [b.paths.find(p => p.length! > 12 && p.name.includes('terrace ascent')), b.paths.find(p => p.length! > 12 && /forum gathering|robotics work cell/.test(p.name)), b.paths.find(p => p.length! > 12 && /planted observation gallery|observation stair landing/.test(p.name)), b.paths.find(p => p.length! > 12 && p.name.includes('interior circulation'))]), data.site.aerial[1]];
    return selected.filter((p): p is Route => !!p && p.points.length >= 2).map(p => ({
      name: 'Study · ' + p.name,
      eye: p.points[0],
      target: p.target ?? p.targets?.[0] ?? p.points[1],
      fov: p.kind === 'cinematic' ? 52 : 60
    }));
  }, [data]);
  const viewpoints: Pose[] = [...supplied, ...saved.poses];
  function recall(p: Pose) {
    queue.current = [];
    setBuilding(p.building ?? 'Both');
    setRoom(p.room ?? '');
    setMode(p.mode ?? 'Materials');
    setLandscape(p.landscape ?? true);
    setContext(p.context ?? true);
    setFov(p.fov);
    setTimeout(() => api.current?.move(p), 140);
  }
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>{message}</p>;
  const selectedPlate = data.plates.find(p => p.file === plate) ?? data.plates[0];
  const legs = (id: string) => {
    if (id === 'A') return [routes[0]];
    if (id === 'E') return [data.site.route, data.site.aerial[1]];
    const b = data.bs[id === 'D' ? 1 : 0];
    const names = id === 'B' ? ['terrace ascent', 'planted observation gallery', 'S001 observation stair landing'] : id === 'C' ? ['campus arrival', 'N001 to N008', 'N018–N022', 'N072 interior circulation', 'planted observation gallery'] : ['campus arrival', 'S015 interior circulation', 'robotics work cell', 'S001 observation stair'];
    return names.map(key => routes.filter(r => r.name.includes(key) && (id === 'B' || b.paths.includes(r))).sort((a, c) => Number(c.complete) - Number(a.complete) || (c.length ?? 0) - (a.length ?? 0))[0]).filter(Boolean);
  };
  return <section className="campus" data-campus="2b"><header className="campus-title"><div><small>Production 2B</small><h3>Architecture and landscape</h3></div><span>{data.bs.length} buildings · Miami waterfront</span></header>
 <nav aria-label="Campus review">{tabs.map(t => <button key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>)}</nav>
 {tab === 'Model' && <><div className="campus-tools"><label>Building<select value={building} onChange={e => {
            setBuilding(e.target.value);
            setRoom('');
          }}>{['Both', 'Northern', 'Southern'].map(v => <option key={v}>{v}</option>)}</select></label><label>Architectural display<select value={mode} onChange={e => setMode(e.target.value as Display)}>{displayModes.map(v => <option key={v}>{v}</option>)}</select></label><label>Architectural region<select value={room} onChange={e => setRoom(e.target.value)}><option value="">Whole building</option>{allRooms.map(r => <option key={r.id} value={r.id}>{r.id} · {r.programName ?? r.program}</option>)}</select></label><label><input type="checkbox" checked={landscape} onChange={e => setLandscape(e.target.checked)} />Landscape</label><label><input type="checkbox" checked={context} onChange={e => setContext(e.target.checked)} />Miami site</label><button onClick={() => api.current?.frame()}>Frame model</button></div>
 <CampusScene {...{
        models,
        building,
        room,
        mode,
        landscape,
        context,
        speed,
        fov,
        api,
        ready
      }} onEnd={() => {
        const next = queue.current.shift();
        if (next) place(next, false, true);
      }} buildings={data.bs} site={data.site} />
 <p role="status">{mode === 'Descriptor evidence' ? 'Gold samples have at least 7 ft covered clearance. Teal samples reach 16 ft. The 3 ft sampling grid is independent of the approved local descriptor scores.' : mode === 'Original saved forms' && !models.length ? 'Restore the approved Miami clusters in Saved cluster forms above to compare the source models.' : shown ? shown.id + ' · ' + shown.source : message}</p>
 <details open><summary>Flythrough and walkthrough</summary><div className="campus-tools"><label>Camera route<select value={routeId} onChange={e => {
              const r = routes.find(r => r.name === e.target.value);
              if (r) place(r, true);
            }}>{routes.map(r => <option key={r.name}>{r.name}</option>)}</select></label><button disabled={!route} onClick={() => route && place(route, false)}>Play route</button><button onClick={() => api.current?.pause()}>Pause</button><label>Walking speed (ft/s)<input type="number" value={speed} min={1} max={24} onChange={e => setSpeed(Math.max(1, Math.min(24, +e.target.value)))} /></label><label>Field of view (°)<input type="number" value={fov} min={30} max={95} onChange={e => setFov(Math.max(30, Math.min(95, +e.target.value)))} /></label></div>
 {route && <p>{route.kind === 'pedestrian' ? n(route.length, 1) + ' ft of tested walking surface. ' + (route.complete ? 'The full proposed path passed.' : 'Playback ends at the limits of the continuous tested segment.') : 'Cinematic camera movement.'}</p>}
 <div className="campus-sequences">{[['A', 'Aerial introduction'], ['B', 'Terraced landscape'], ['C', 'Northern interiors'], ['D', 'Southern interiors'], ['E', 'Exchange court and bay']].map(([id, label]) => <details key={id}><summary>{id} · {label}</summary><button onClick={() => {
              const [first, ...rest] = legs(id);
              queue.current = rest;
              if (first) place(first, false, true);
            }}>Play sequence {id}</button>{legs(id).map((r, i) => <button key={r.name} onClick={() => place(r, false)}>{i + 1}. {r.name}</button>)}</details>)}</div></details>
 <details><summary>Saved cameras and exports</summary><div className="campus-tools"><label>Camera name<input value={cameraName} onChange={e => setCameraName(e.target.value)} placeholder="Waterfront overlook" /></label><button onClick={() => {
            const p = api.current?.pose();
            if (!p) return;
            const name = cameraName.trim() || 'Camera ' + (saved.poses.length + 1);
            if (viewpoints.some(p => p.name === name)) {
              setMessage('Choose a distinct camera name.');
              return;
            }
            if (save({
              ...saved,
              poses: [...saved.poses, {
                ...p,
                name,
                building,
                room,
                mode,
                landscape,
                context
              }]
            })) {
              setPoseId(name);
              setCameraName('');
              setMessage('Saved ' + name);
            }
          }}>Save viewpoint</button><label>Saved viewpoint<select value={poseId} onChange={e => {
              setPoseId(e.target.value);
              const p = viewpoints.find(p => p.name === e.target.value);
              if (p) recall(p);
            }}><option value="">Choose camera</option>{viewpoints.map(p => <option key={p.name}>{p.name}</option>)}</select></label><button disabled={saved.poses.length < 2} onClick={() => {
            const r = {
              name: 'Custom path ' + (saved.routes.length + 1),
              kind: 'custom cinematic',
              points: saved.poses.map(p => p.eye),
              targets: saved.poses.map(p => p.target)
            };
            if (save({
              ...saved,
              routes: [...saved.routes, r]
            })) setRoute(r.name);
          }}>Create path from saved cameras</button><button onClick={() => api.current?.capture()}>Capture 3840 px still</button></div>
 <div className="campus-links">{[...data.bs, data.site.shared].map(m => <a key={m.file} href={campusRoot + m.file} download>{m.file}</a>)}<button onClick={() => combinedGlb().catch(e => setMessage(String(e)))}>Download combined GLB</button><button onClick={() => api.current?.obj().catch(e => setMessage(String(e)))}>Export OBJ and MTL</button><button onClick={() => download('Miami-camera-routes.json', new Blob([JSON.stringify({
            unit: 'world feet',
            up: 'Y',
            eyeHeightFeet: 5.2,
            poses: viewpoints,
            routes
          }, null, 2)], {
            type: 'application/json'
          }))}>Export camera paths</button></div><p>GLB uses metres. OBJ, schedules and camera points use the original Y-up feet. Multiply camera coordinates by 0.3048 in a metre-based renderer. Custom camera paths follow saved viewpoints in creation order and require collision review.</p></details></>}
 {tab === 'Drawings' && <><div className="campus-tools"><label>Drawing<select value={selectedPlate.file} onChange={e => setPlate(e.target.value)}>{data.plates.map(p => <option key={p.file} value={p.file}>{p.title}</option>)}</select></label><a href={campusRoot + selectedPlate.file} download>Download drawing</a></div><img className="campus-plate" src={campusRoot + selectedPlate.file} alt={selectedPlate.title} /><p>Print vector plans at 100% for 1/20 inch = 1 ft. Floor labels use the original world elevation in feet.</p></>}
{tab === 'Floor areas' && <><p>{data.totals[0].method}</p>{data.totals.map(t => <section key={t.name}><h4>{t.name} · {n(t.schedule.reduce((s, r) => s + r.gross, 0))} ft² gross</h4><table><thead><tr>{['Floor elevation', 'Gross ft²', 'Net program ft²', 'Aisle ft²', 'Core ft²', 'Service ft²', 'Core reserve ft²', 'Planned core / gross'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{t.schedule.map(f => <tr key={f.level}>{[n(f.level, 2), n(f.gross), n(f.net), n(f.aisle), n(f.core), n(f.services), n(f.coreReserve), n(f.plannedCorePercent, 1) + '%'].map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody></table><p>The 20–30% target includes constructed core, service space and a separately drawn expansion reserve. Reserved area is part of the current floor plate. Its conversion would reduce assignable program area. The inherited stair footprint is measured from the exported solids. All 15 elevations meet the planning target with the drawn reserves included.</p>
 <details><summary>Program and outdoor areas</summary><table><tbody>{Object.entries({
                ...t.sectors,
                ...t.landscape
              }).map(([k, v]) => <tr key={k}><th>{k}</th><td>{n(v)} ft²</td></tr>)}</tbody></table></details></section>)}<h4>Net floor area by use</h4>{data.whole.buildings.map(b => <section key={b.name}><h5>{b.name}</h5><table><tbody>{Object.entries(b.accounting).map(([use, v]) => <tr key={use}><th>{use}</th><td>{n(v)} ft²</td></tr>)}</tbody></table><p>Outdoor walking and gathering surfaces, sampled at 1 ft. Covered {n(b.exterior.reduce((s, e) => s + e.covered, 0))} ft² · open to sky {n(b.exterior.reduce((s, e) => s + e.open, 0))} ft² · low overhead {n(b.exterior.reduce((s, e) => s + e.restricted, 0))} ft².</p></section>)}<h4>Shared site landscape</h4>{data.site.layers.map(l => <p key={l.id}>{l.id} · {n(l.area)} ft² · {l.classification}</p>)}<a href={campusRoot + 'Schedule.json'} download>Download measured schedule</a></>}
 {tab === 'Descriptor review' && <><label>Evaluation region<select value={evidence} onChange={e => setEvidence(e.target.value)}>{data.evaluations.map(e => <option key={e.id}>{e.id}</option>)}</select></label>{evaluation && <><h4>{focus?.programName ?? focus?.program}</h4><table><thead><tr><th>Method</th>{['OV', 'VC', 'CA', 'VI', 'CE'].map(k => <th key={k}>{k}</th>)}</tr></thead><tbody>{(['published', 'refined'] as const).map(k => <tr key={k}><th>{k === 'published' ? 'Published' : 'Refined candidate'}</th>{codes.map(c => <td key={c}>{n(evaluation.current[k][c], 1)}</td>)}</tr>)}</tbody></table><table><thead><tr><th>Physical measurement</th>{original && <th>2A.1 provisional</th>}{evaluation.alternatives.length > 0 && <th>{evaluation.alternatives[0].id === 'acoustic' ? 'Acoustic screen option' : 'Occupation option'}</th>}<th>Developed</th></tr></thead><tbody>{measurements.map(([k, label, u]) => <tr key={k}><th>{label}</th>{original && <td>{n(original.measures[k], 1)} {u}</td>}{evaluation.alternatives.length > 0 && <td>{n(evaluation.alternatives[0].measures[k], 1)} {u}</td>}<td>{n(evaluation.current.measures[k], 1)} {u}</td></tr>)}</tbody></table></>}
 {evaluation?.optionsFile && <p>{evaluation.alternatives[0]?.description} <a href={campusRoot + evaluation.optionsFile} download>Download building comparison options</a></p>}
 {evaluation?.current.review && <CampusReview key={evaluation.id} id={evaluation.id} record={evaluation.current.review} />}
 <p>Centralized awaits your floor-by-floor confirmation. The five provisional 2A.1 selections and their review drawings remain available under Descriptor-driven interiors. Scores from an earlier geometry apply to that revision only.</p>
 {data.totals.map(b => <details key={b.name}><summary>{b.name} · building-scale physical measurements</summary><table><thead><tr>{['Elevation', 'Covered ft²', 'Largest connected ft²', 'Actual clear ft³', '≥16 ft covered ft²', '≥16 ft covered ft³', 'Clear rays', 'Reach ft'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{b.levels.map(l => <tr key={l.level}>{[n(l.level, 2), n(l.covered), n(l.largest), n(l.clearAir), n(l.doubleArea), n(l.doubleVolume), n(l.rays ? 100 * l.clearRays / l.rays : 0, 1) + '%', n(l.reach, 1)].map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody></table></details>)}<h4>Measurements across both buildings</h4><table><thead><tr>{['Scope', 'Supported, covered ft²', 'Clear volume ft³', 'Double-height ft²', 'Double-height ft³', 'Clear rays / tested'].map(k => <th key={k}>{k}</th>)}</tr></thead><tbody>{[...data.whole.buildings, {
            name: 'Combined site',
            physical: data.whole.combined
          }].map(({
            name,
            physical: m
          }) => <tr key={name}><th>{name}</th>{[n(m.covered), n(m.clearAir), n(m.doubleArea), n(m.doubleVolume), n(m.clearRays) + ' / ' + n(m.rays)].map((v, i) => <td key={i}>{v}</td>)}</tr>)}</tbody></table><p>Confirmed gathering area and the surrounding floor reachable from it await architectural review.</p><p>Local evaluations use the approved November 30 implementations. The whole-campus schedule adds disjoint floor and volume samples from the two buildings. Connected fields and sightlines are measured within each building.</p></>}
 {tab === 'Development record' && <><p>The approved Northern and Southern forms supply the world-space geometry. The five earlier study selections are provisional. New tenant wings follow the nearest letter-derived floor direction. Curved street frontages use the space left between those wings, the saved studies and the amphitheater treads.</p>
 {data.bs.map(b => <details key={b.parent}><summary>{b.name} · original {b.parent.slice(0, 8)}</summary><p>{n(b.schedule.interventions)} ft² of architectural intervention and {n(b.schedule.publicWay)} ft² of public way in a {n(b.schedule.parcel)} ft² perimeter. {n(b.schedule.retainedPlan)} ft² remains as inherited architecture, reserve or exterior space. This footprint measure spans all storeys.</p><p>{b.checks.map(c => c.role + ' ' + c.cap + ' ft · ' + c.above + ' over-limit faces').join(' / ')}</p><table><thead><tr><th>Survey region</th><th>Developed use</th><th>Disposition</th></tr></thead><tbody>{b.fields.map(f => <tr key={f.id}><td>{f.id}</td><td>{f.purpose}</td><td>{f.reason}</td></tr>)}</tbody></table></details>)}
 <h4>Architectural review</h4><p>Review S015 for the controlled corner, N072 for the waterfront edge, and N001–N008 for the internal condition. The shared forum passage strengthens the case for reading the internal study across the two footprints.</p><p>Production 3 should begin with floor-by-floor gathering confirmation, followed by exit and lift design, structural spans and lateral loads, controlled laboratory thresholds, service access, and coastal roof drainage and planting loads. The detailed cluster choices and camera sequences await architectural approval.</p><a href={campusRoot + 'Schematic-review.md'} download>Download the architectural review</a></>}
 </section>;
}
