const path = require('node:path');
const { root, index, digest, unzip } = require('../articulation-refinement-solids.cjs');
const fs = require('node:fs');
const { bounds, overlaps } = require('../articulation-campus/model.cjs');
const { stations, chains, polygonBox } = require('../articulation-source/plan.cjs');
const { axes, stroke } = require('../articulation-campus/layout.cjs');

function galleryEnvelope(ctx) {
  const { m, f } = ctx;
  const checkpoint = index.clusters.find(c => c.id === m.parent);
  const file = path.join(root, 'approved-miami-clusters', m.parent.slice(0, 8) + '.json.gz');
  if (digest(fs.readFileSync(file)) !== checkpoint.archiveHash) throw Error('Cluster archive checksum');
  const archive = unzip(file);
  const gallery = archive.design.architecture.components.filter(c => c.id.startsWith('linear-edge-gallery/'))
    .map(c => ({ ...c, box: bounds(c.mesh), body: f.solid(c.mesh) }));
  const letters = new Map(archive.orientation.components.filter(c => c.id.startsWith('linear-edge-gallery/')).map(c => [c.id, c]));
  const roofs = gallery.filter(c => c.id.endsWith('/enclosed roof'));
  const lower = roofs.find(c => c.id.includes('/lower-'));
  const upper = roofs.filter(c => c.id.includes('/upper-'));
  const scopes = [];
  const covered = [];
  const decks = [f.project(lower.body)];
  for (const roof of upper) {
    const floorId = roof.id.replace('enclosed roof', 'contour floor');
    const floor = gallery.find(c => c.id === floorId);
    const floorPlan = f.project(floor.body), roofPlan = f.project(roof.body);
    // Recesses at a letter edge are part of the building envelope. Keep planting outside both contours.
    covered.push(f.join([floorPlan, roofPlan]));
    decks.push(floorPlan);
    const inside = f.clip(floorPlan, roofPlan);
    const surface = m.surfaces.find(s => s.source === floorId && s.category === 'source floor');
    Object.assign(surface, { rings: f.contours(inside), area: inside.area(), program: 'Enclosed client gallery' });
    scopes.push({ id: roof.id, floorId, roofLevel: roof.box.hi[1], floorLevel: floor.box.hi[1],
      roof: f.contours(roofPlan), inside: surface.rings, enclosedFt2: inside.area(), roofFt2: roofPlan.area() });
  }
  const outside = f.cut(f.join(decks), f.join(covered));
  const y = lower.box.hi[1];
  const holes = f.join(m.cores.filter(c=>c.area && c.levels[0] < y && c.levels.at(-1) >= y-.1).map(c=>f.rings(c.rings)));
  const deck = f.cut(outside, holes);
  m.surfaces = m.surfaces.filter(s => s.category !== 'elevated exterior gallery');
  m.surfaces.push({ source: lower.id, type: 'linear-edge-gallery', category: 'elevated exterior gallery',
    level: y, rings: f.contours(deck), area: deck.area(), program: 'Exterior collaboration and waterfront promenade' });
  m.routeCandidates = m.routeCandidates.filter(r => !r.name.includes('Upper landscaped'));
  const walks = [];
  for (const run of chains(stations(f.contours(f.inset(deck,-2.3)), 2), .75, 2)) {
    if (run.length < 5) continue;
    const points = run.map(row => row.point(.5));
    // Use only full-width runs entirely supported on the source deck.
    let segment = [];
    const finish = () => {
      if (segment.length >= 5) {
        const route = { source: lower.id, space: 'linear-edge-gallery', name: 'Upper landscaped gallery ' + walks.length,
          kind: 'walking', points: segment.map(p=>[p[0],y+5.2,p[1]]) };
        walks.push(route);
      }
      segment = [];
    };
    for (const p of points) {
      if (segment.length && f.cut(stroke(f, [[segment.at(-1),p]],4.4),deck).area()>.002) finish();
      segment.push(p);
    }
    finish();
  }
  m.routeCandidates.push(...walks);
  const exteriorWalls = gallery.filter(c => /\/side-|\/perimeter closures|\/edge-column-/.test(c.id));
  const restore = f.union([...upper, ...exteriorWalls].map(c=>c.body));
  // Original return webs and source letter elevations determine each aperture. A full-depth
  // rectangle must clear the finished original geometry before a thin recessed pane is emitted.
  const panes = [];
  for (const web of exteriorWalls.filter(c => /daylight-return-[1-9]\d*-\d+$/.test(c.id))) {
    const sourceLetters = web.sources.map(id=>letters.get(id));
    if (sourceLetters.some(l=>!l)) throw Error('Missing source letter for '+web.id);
    const crest = Math.max(...sourceLetters.map(l=>bounds(l.mesh).hi[1]));
    const ring = f.contours(f.project(web.body))[0];
    if (!ring?.length) continue;
    const ends = ring.map((a,i)=>[a,ring[(i+1)%ring.length]]).sort((a,b)=>length(b)-length(a))[0];
    function length(pair) {return Math.hypot(pair[0][0]-pair[1][0],pair[0][1]-pair[1][1]);}
    const ax = axes(...ends[0], Math.atan2(ends[1][1]-ends[0][1],ends[1][0]-ends[0][0]));
    const uv = ring.map(p=>ax.local(...p)), us=uv.map(p=>p[0]), vs=uv.map(p=>p[1]);
    const u0=Math.min(...us),u1=Math.max(...us),v0=Math.min(...vs),v1=Math.max(...vs);
    const mid=(v0+v1)/2, side=web.id.split('/daylight-return-')[0];
    const rank=Number(web.id.split('/daylight-return-')[1].split('-')[0]);
    const top=web.box.hi[1], bottom=web.box.lo[1];
    const prior = [];
    for (const l of letters.values()) {
      if (!l.id.startsWith(side+'/lift-'+(rank-1)+'/')) continue;
      const spans=[];
      for (let i=0;i<l.mesh.positions.length;i+=3) spans.push(ax.local(l.mesh.positions[i],l.mesh.positions[i+2])[1]);
      if (Math.max(...spans)>=v0-.015 && Math.min(...spans)<=v1+.015) prior.push(bounds(l.mesh).hi[1]);
    }
    const z0 = crest>top+.05 ? top : Math.max(...prior);
    const z1 = crest>top+.05 ? crest : bottom;
    const trace = { id:web.id, sources:web.sources, returnPlan:[ring], webBottom:bottom, webTop:top, panes:[] };
    panes.push(trace);
    if (!Number.isFinite(z0)||z1-z0<.16) continue;
    const low=z0+.04, high=z1-.04;
    const query=f.prism(polygonBox(f,ax,(u0+u1)/2,mid,u1-u0-.014,v1-v0-.014),low,high-low);
    const box=bounds(f.mesh(query)), blocked=[];
    for (const c of gallery) {
      if(!overlaps(box,c.box)) continue;
      const hit=f.clip(query,c.body);
      if(hit.isEmpty() || hit.volume()<.000001) continue;
      const xs=f.contours(f.project(hit)).flat().map(p=>ax.local(...p)[0]);
      if(xs.length) blocked.push([Math.min(...xs)-.015, Math.max(...xs)+.015]);
    }
    let left=u0+.045;
    for(const [a,b] of [...blocked.sort((a,b)=>a[0]-b[0]),[u1-.045,u1]]) {
      const right=Math.min(a,u1-.045);
      if(right-left>.14){
        const plan=polygonBox(f,ax,(left+right)/2,mid,right-left,Math.min(.10,(v1-v0)*.35));
        const record={id:web.id,source:web.sources.join(' + '),sector:'gallery'};
        const mesh=ctx.emit(record,'recessed return glass '+trace.panes.length,'glass',plan,low,high-low);
        if (mesh) {
          const box=bounds(mesh);
          trace.panes.push({rings:f.contours(f.project(f.solid(mesh))), bottom:box.lo[1], top:box.hi[1],
            apertureWidth:right-left, depth:v1-v0});
        }
      }
      left=Math.max(left,b);
    }
  }
  const archiveData = { sourceArchive:checkpoint.archiveHash, scopes, lowerRoof:lower.id,
    deck:f.contours(deck), deckLevel:y, deckFt2:deck.area(), enclosedOverlapFt2:f.clip(deck,f.join(covered)).area(),
    walks, returns:panes, walls:exteriorWalls.length, facadeCuts:0 };
  if (!deck.area() || archiveData.enclosedOverlapFt2>.01 || !walks.length || !panes.some(t=>t.panes.length)) throw Error('Invalid gallery survey '+m.name);
  return { restore, archiveData, envelope:[...upper,...exteriorWalls] };
}
module.exports={galleryEnvelope};
