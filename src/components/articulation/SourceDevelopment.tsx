'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CampusScene, { type Controls } from './CampusScene';
import type { Route, Site, Building, Pose } from './campusData';

const versions = {
  final: 'Developed architecture',
  original: 'Original saved forms',
  '2b': 'Production 2B',
  retained: 'Retained components',
  adapted: 'Adapted components',
  removed: 'Removed material',
  reconstructed: 'Reconstructed elements',
  added: 'Added elements'
} as const;
type Version = keyof typeof versions;
type Asset = {
  file: string;
  sha256: string;
};
type Model = Pick<Building, 'name' | 'polygon' | 'scale' | 'rooms'> & {
  assets: Record<string, Asset>;
  triangles: number;
  adapted: number;
  components: number;
};
type Review = {
  buildings: Model[];
  site: Pick<Site, 'shared'>;
  series: (Route & {
    building: string;
  })[];
  landscapeRoutes?: (Route & { building: string })[];
  files: {
    file: string;
    caption: string;
    building?: string;
  }[];
};
type InteriorView = { id: string; title: string; camera?: { eye: Pose['eye']; at: Pose['target'] } };
type Measurement = {
  regions?: InteriorView[];
  gardens?: InteriorView[];
  name: string;
  checks: {
    region: string;
    cap: number;
    highFaces: number;
    totalExcessFt3?: number;
  }[];
  probes: {
    name: string;
    obstructionFt3: number;
    supported: number;
    samples: number;
  }[];
  levels: {
    level: number;
    supported: number;
    coveredClear: number;
    open: number;
    covered16: number;
  }[];
};
// Production 3.2 Stage A adds the inter-cluster landscape to the unchanged Production 3.1 buildings.
const stage = '/architectural-articulation/production-3.2/v1/';
const coordinated = stage + 'review/';
const studyRoot = stage + 'b1/';
function CirculationStudy() {
  return <section aria-label="Circulation study">
    <h4>Stepped Amphitheater · Architectural review</h4>
    <p>The model shows the widened crossing. Core options A and B remain drawing studies. Review the six unresolved onward paths and the gallery stair connections before selecting a layout.</p>
    <p><a href={studyRoot+'Review.pdf'} target="_blank" rel="noreferrer">Open the 22-sheet review</a> · <a href={stage+'review/index.html'}>Previous Stage A review</a></p>
    <a href={studyRoot+'packet.pdf'} target="_blank" rel="noreferrer"><img alt="Saved rule, extension rule and resulting terraces" style={{width:'100%',maxWidth:960,height:'auto'}} src={studyRoot+'packet.webp'} /></a>
    <h4>Download study files</h4>
    <div style={{display:'flex',gap:16,flexWrap:'wrap'}}>
      {[['Review.pdf','Review PDF'],['Miami-site.glb','Full site GLB'],['Landscape.glb','Court GLB'],['packet.zip','InDesign and links'],['packet.pdf','Rule PDF'],['packet.png','Print PNG'],['packet.webp','WebP'],['Floors.json','Core options'],['Study-impact.json','Study areas'],['Access.json','Route tests'],['Route.json','Crossing measurements']].map(([file,title])=>
        <a download key={file} href={studyRoot+file}>{title}</a>)}
    </div>
  </section>
}
function StageDownloads({ root }: { root: string }) {
  return <section aria-label="Coordinated Stage A">
    <h4>Exchange court · Stage A review</h4>
    <p><a href={coordinated + 'index.html'}>Review the route, matched views and area schedules</a> · <a href={coordinated + 'Rules.json'}>Rule evidence</a> · <a href={coordinated + 'Areas.json'}>Measured areas</a></p>
    <p>Crown stairs connect T4 to T2. Step-free access, discharge and vehicle turning remain under review.</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(310px,100%),1fr))',gap:16}}>
      {['packet','posters'].map((id,i)=><div key={id}>
        <a href={coordinated+id+'.pdf'}><img loading="lazy" style={{width:'100%',height:210,objectFit:'contain',background:'#000'}} alt={i?'Exchange court study':'Stepped Amphitheater rules'} src={coordinated+id+'.webp'}/></a>
        <strong>{i?'18 × 18 in poster':'22 × 11 in sheet'}</strong>
        {['pdf','png','webp','zip'].map(ext=><span key={ext}> · <a download href={coordinated+id+'.'+ext}>{ext==='zip'?'InDesign + Links':ext.toUpperCase()}</a></span>)}
      </div>)}
    </div>
    <h4>Model downloads · world coordinates</h4>
    {['Miami-site','Campus','Landscape'].map((id,i)=><p key={id}>{['Full site','Buildings and landscape','Terraces and court'][i]}
      {i!==1&&<> · <a download href={coordinated+id+'.glb'}>GLB</a></>}
      {i===2&&<> · <a download href={coordinated+'Landscape.3dm'}>Rhino</a></>}
      {' · '}<a download href={coordinated+id+'-OBJ.zip'}>OBJ + MTL</a></p>)}
    {['Northern','Southern','S015','N072','N008'].map(id=><p key={id}>{id} · 3.1
      {['glb','3dm','obj.gz'].map(ext=><span key={ext}> · <a download href={root+id+'.'+ext}>{ext.toUpperCase()}</a></span>)}</p>)}
    <p><a download href={root+'Miami.mtl'}>3.1 OBJ materials</a> · <a href={stage+'Report.html'}>Earlier Stage A archive before stair coordination</a></p>
    <details><summary>Individual coordinated illustrations</summary>{['05-court-axon','09-section-longitudinal','11-view-upper-terrace-north','12-view-crossing-north','13-view-court-to-terraces'].map(id=><p key={id}>{id}
      {' · '}<a download href={coordinated+id+'.png'}>PNG</a> · <a download href={coordinated+id+'.webp'}>WebP</a></p>)}</details>
  </section>
}
export default function SourceDevelopment({ interiors = false, detail = false, resolution = false, coordination = false, stageA = false, b1 = false }: { coordination?: boolean; resolution?: boolean; interiors?: boolean; detail?: boolean; stageA?: boolean; b1?: boolean }) {
  const root = coordination ? '/architectural-articulation/production-3.1/v1/' : resolution ? '/architectural-articulation/production-3/v1/' : detail ? '/architectural-articulation/production-2b3/v1/' : interiors ? '/architectural-articulation/production-2b2/v2/' : '/architectural-articulation/production-2b1/v1/';
  const [review, setReview] = useState<Review>(),
    [measures, setMeasures] = useState<Measurement[]>([]),
    [version, setVersion] = useState<Version>('final'),
    [building, setBuilding] = useState('Both'),
    [context, setContext] = useState(false),
    [status, setStatus] = useState('Opening repository models…'),
    [route, setRoute] = useState(''),
    [speed, setSpeed] = useState(5);
  const api = useRef<Controls | null>(null),
    savedPose = useRef<Pose | null>(null);
  const ready = useCallback((s: string) => {
    setStatus(s);
    if (s === 'Models ready' && savedPose.current) api.current?.move(savedPose.current);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    async function read(name: string, base = root) {
      const r = await fetch(base + name + '.json', {
        signal: controller.signal
      });
      if (!r.ok) throw Error('Could not open ' + name);
      return r.json();
    }
    Promise.all([read('Review', b1 ? studyRoot : stageA ? coordinated : root), read('Northern-measure'), read('Southern-measure')]).then(([v, n, s]) => {
      setReview(v);
      setMeasures([n, s]);
    }).catch(e => {
      if (!controller.signal.aborted) setStatus(String(e));
    });
    return () => controller.abort();
  }, [root, stageA, b1]);
  const models = useMemo(() => review?.buildings.map(b => ({
    ...b,
    ...(b.assets[version] ?? b.assets.final)
  })) ?? [], [review, version]);
  const available = review ? [...review.series, ...(review.landscapeRoutes ?? [])].filter(r => building === 'Both' || r.building === building) : [];
  const views = measures.filter(m => building === 'Both' || m.name === building).flatMap(m => [...(m.regions ?? []), ...(m.gardens ?? [])].filter(v => v.camera).map(v => ({ ...v, label: m.name + ' · ' + v.id + ' · ' + v.title })));
  const selected = available.find(r => r.name === route) ?? available[0];
  return <section className="campus" data-source-development><header className="campus-title"><div><small>{b1 ? 'Production 3.2 Stage B1' : stageA ? 'Production 3.2 Stage A' : coordination ? 'Production 3.1' : resolution ? 'Production 3' : detail ? 'Production 2B.3' : interiors ? 'Production 2B.2' : 'Production 2B.1'}</small><h3>{b1 ? 'Crossing, exit routes and core options' : stageA ? 'Inter-cluster Stepped Amphitheater landscape' : resolution ? 'Schematic architecture and three studies' : detail ? 'Interior detailing and rendering' : interiors ? 'Client interiors and gardens' : 'Source geometry development'}</h3></div></header>
 <div className="aa-tools"><label>Building <select value={building} onChange={e => setBuilding(e.target.value)}>{['Both', 'Northern', 'Southern'].map(k => <option key={k}>{k}</option>)}</select></label>
 <label>Geometry <select value={version} onChange={e => {
          savedPose.current = api.current?.pose() ?? null;
          setVersion(e.target.value as Version);
          setStatus('Opening geometry…');
        }}>{Object.entries(versions).map(([k, v]) => <option value={k} key={k}>{coordination && k === '2b' ? 'Production 3' : resolution && k === '2b' ? 'Production 2B.3' : detail && k === '2b' ? 'Production 2B.2' : detail && ['removed','adapted','retained'].includes(k) ? v + ' (2B.2)' : interiors && k === '2b' ? 'Production 2B.1' : v}</option>)}</select></label>
 <label><input type="checkbox" checked={context} onChange={e => setContext(e.target.checked)} /> Miami site</label>
 <button onClick={() => api.current?.frame()}>Frame buildings</button><button onClick={() => api.current?.capture()}>Save camera image</button></div>
 {review && <CampusScene buildings={models} site={review.site} models={[]} api={api} ready={ready} onEnd={() => {}} showCourt={version === 'final' || version === '2b'} comparisonColor={({
      adapted: '#b98659',
      removed: '#c95a49',
      reconstructed: '#5e8eac',
      added: '#779956'
    } as Partial<Record<Version, string>>)[version]} mode="Materials" room="" building={building} context={context} landscape fov={48} speed={speed} roleFilter={version === 'added' || version === 'reconstructed' ? version : undefined} />}
 <p role="status">{status}</p>
 {b1 && <CirculationStudy />}
 {stageA && <StageDownloads root={root} />}
 {!b1 && coordination && <p>Architectural review · Proposed openings and exterior landings require confirmation. <a href={root + 'Coordination.html'}>Inspect exits, floor areas and core schedules</a> · <a href={root + 'Standards.html'}>Drawing standards</a></p>}
 {!b1 && resolution && <p><a href={root + 'Report.html'}>Drawing set and model index</a> · <a href={root + 'Interface.pdf'}>Assignment packet</a> · <a href={root + 'Posters.pdf'}>Three posters</a> · <a href={root + 'Cameras.json'} download>Camera tracks</a></p>}
 {detail && <p><a href={root + 'Report.html'} target="_blank" rel="noreferrer">Open architectural review</a> · <a href={root + 'Entrance.svg'} target="_blank" rel="noreferrer">Northern entrance decision</a> · <a href={root + 'Cameras.json'} download>Camera tracks</a></p>}
 {interiors && views.length > 0 && <label>Interior or garden viewpoint <select defaultValue="" onChange={e => { const view = views.find(v => v.label === e.target.value); if (view?.camera) { const pose = { name: view.label, eye: view.camera.eye, target: view.camera.at, fov: 65 }; api.current?.move(pose); savedPose.current = pose; } }}><option value="">Choose a space</option>{views.map(v => <option key={v.label} value={v.label}>{v.label}</option>)}</select></label>}
 <div className="aa-tools"><label>Camera sequence <select value={selected?.name ?? ''} onChange={e => setRoute(e.target.value)}>{available.map(r => <option key={r.name}>{r.name}</option>)}</select></label><button disabled={version !== 'final' || !selected} onClick={() => selected && api.current?.play(selected, false)}>Play</button><button onClick={() => api.current?.pause()}>Pause</button>
 <label>Speed <input type="range" min={1} max={12} value={speed} onChange={e => setSpeed(Number(e.target.value))} /></label></div>
 {selected && <p>{selected.kind === 'cinematic' ? 'Exterior camera path' : selected.complete ? 'Continuous checked walking segment' : 'Checked portion of a longer route'}{selected.length ? ' · ' + selected.length.toFixed(1) + ' ft' : ''}</p>}
 <details><summary>{b1 ? "Earlier drawings from Stage A" : stageA ? 'Archived drawings before coordination' : 'Drawings and matched views'}</summary><ul>{review?.files.filter(v => building === 'Both' || !v.building || v.building === building).map(p => <li key={p.file}><a href={(stageA || b1 ? stage : root) + p.file} target="_blank" rel="noreferrer">{p.caption}</a></li>)}</ul></details>
 <details><summary>Whole-building measurements</summary>{measures.filter(m => building === 'Both' || m.name === building).map(m => <section key={m.name}><h4>{m.name}</h4><p>{m.checks.map(b => b.region + ' ' + b.cap + ' ft · ' + (b.totalExcessFt3 != null ? b.totalExcessFt3.toFixed(3) + ' ft³ above limit' : b.highFaces + ' faces above limit')).join(' / ')}</p><table><thead><tr>{['Elevation (ft)', 'Supported (ft²)', 'Clear covered (ft²)', 'Open (ft²)', 'Covered ≥16 ft (ft²)'].map(k => <th key={k}>{k}</th>)}</tr></thead><tbody>{m.levels.map(l => <tr key={l.level}>{[l.level, l.supported, l.coveredClear, l.open, l.covered16].map((v, i) => <td key={i}>{v.toLocaleString()}</td>)}</tr>)}</tbody></table><p>{interiors ? 'Occupied floor zones use a 2 ft survey grid and suspended rooms use a 0.5 ft grid.' : 'Areas use a 2 ft survey grid.'} Centralized grades await floor-by-floor review.</p><ul>{m.probes.map((p, i) => <li key={i}>{p.name} · {p.obstructionFt3 != null && p.obstructionFt3 + ' ft³ obstruction · '}{p.supported}/{p.samples} bearing samples</li>)}</ul></section>)}</details>
 <details open={!stageA}><summary>{stageA?'Production 3.1 evidence and earlier exports':'Models and evidence'}</summary>{!stageA && <p><a href={root + 'Miami-site.glb'} download>Combined Miami site GLB</a> · <a href={root + 'Campus.glb'} download>Architecture and landscape GLB</a> · {!resolution && <><a href={root + 'Architecture.glb'} download>Architecture GLB</a> · </>}<a href={root + 'Campus.obj.gz'} download>Combined OBJ (gzip)</a> · <a href={root + 'Miami.mtl'} download>OBJ materials</a></p>}
 {review?.buildings.map(b => <p key={b.name}><strong>{b.name}</strong> · <a href={root + b.name + '.glb'} download>GLB</a> · <a href={root + b.name + '.obj.gz'} download>OBJ (gzip)</a> · <a href={root + b.name + '.json'}>Source ledger</a> · <a href={root + b.name + '-measure.json'}>Geometry audit</a>{resolution ? <> · <a href={root + b.name + '.3dm'} download>Rhino 3DM</a> · <a href={root + b.name + '-audit.json'}>Envelope audit</a></> : detail ? <> · <a href={root + b.name + '.3dm'} download>Rhino 3DM</a> · <a href={root + b.name + '-render.glb'} download>Render GLB</a> · <a href={root + b.name + '-layouts.json'}>Layout comparisons</a></> : <> · <a href={root + b.name + '-fields.json'}>Source field comparisons</a> · <a href={root + b.name + '-final-studies.json'}>Study evaluations</a> · <a href={root + b.name + '-final-whole.json'}>Building evaluation</a></>}</p>)}
 {interiors && !detail && !resolution && <p><a href={root + 'Typology-review.html'}>Gallery roofs, facade returns and terraced garden comparisons</a></p>}
 <a href={root + 'Report.html'}>Development report and comparison tables</a></details></section>;
}
