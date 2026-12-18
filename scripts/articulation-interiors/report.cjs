const fs = require('node:fs'),
  path = require('node:path');
const {
  out,
  previous,
  campus,
  checkpoint,
  read,
  save,
  names,
  palette
} = require('./project.cjs');
const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const fmt = v => v == null ? '—' : Number(v).toLocaleString('en-US', {
  maximumFractionDigits: 1
});
const link = (href, title) => '<a href="' + esc(href) + '">' + esc(title) + '</a>';
const table = (head, rows) => '<table><thead><tr>' + head.map(s => '<th>' + esc(s) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(s => '<td>' + esc(s) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
const picture = (filename, label) => '<figure><a href="' + esc(filename) + '"><img loading="lazy" src="' + esc(filename) + '" alt="' + esc(label) + '"></a><figcaption>' + esc(label) + '</figcaption></figure>';
const metrics = {
  dominant: 'Largest continuous qualifying floor (ft²)',
  combined: 'All qualifying open floor (ft²)',
  air: 'Largest sampled clear volume (ft³)',
  verifiedFloor: 'Verified floor (ft²)',
  sight: 'Clear same-floor sightlines (%)',
  walk: 'Connected circulation floor (ft²)',
  doubleArea: 'Double-height floor (ft²)',
  doubleAir: 'Double-height volume (ft³)'
};
const grades = {
  openVolume: 'Open Volume',
  visuallyConnected: 'Visually Connected',
  circulationActivated: 'Circulation Activated',
  verticallyIntegrated: 'Vertically Integrated'
};
function compare(a, b) {
  if (!a || !b) throw Error('Descriptor evidence missing');
  return table(['Physical measurement', '2B.1', '2B.2'], Object.entries(metrics).map(([key, label]) => [label, fmt(a.measures[key]), fmt(b.measures[key])])) + table(['Descriptor', 'Published 2B.1', 'Published 2B.2', 'Refined 2B.1', 'Refined 2B.2'], Object.entries(grades).map(([key, title]) => [title, fmt(a.published[key]), fmt(b.published[key]), fmt(a.refined[key]), fmt(b.refined[key])]).concat([['Centralized', 'Pending', 'Pending', 'Pending', 'Pending']]));
}
const studyLinks = (name, region) => [['Original', 'original'], ['2B.1', 'previous'], ['2B.2', 'final']].map(([label, stage]) => {
  const stem = name + '-' + region.id + '-' + stage;
  return '<div>' + picture(stem + '.png', label + ' · same eye position') + link(stem + '-plan.svg', 'Floor plan') + ' · ' + link(stem + '-section.svg', 'Eye-position section') + '</div>';
}).join('');
function assemble() {
  const review = read(out, 'Review'),
    site = read(out, 'Site-checks'),
    files = read(out, 'Campus-drawings');
  let body = '<h1>Miami Innovation Exchange</h1><p>Production 2B.2 · Interior architecture and terraced gardens</p>';
  body += '<p>'+link('Typology-review.html','Gallery roofs, original facade openings and four-tier amphitheater comparisons')+'</p>';
  body += '<div class="grid">' + ['original', 'previous', 'final'].map((s, i) => picture('Campus-' + s + '.png', ['Original saved forms', 'Production 2B.1', 'Production 2B.2'][i])).join('') + '</div><p>' + link('Campus-plan.svg', 'Combined site plan') + ' · ' + link('Campus.glb', 'Combined architectural model') + ' · ' + link('Miami-site.glb', 'Architecture on the Miami site') + '</p>';
  body += '<p>Room areas use a 2 ft floor grid, tightened to 0.5 ft in the suspended room. Enclosed area requires a bearing surface, at least 7 ft of headroom, cover and six of eight horizontal rays meeting geometry within 48 ft. Double-height area requires 16 ft overhead. Furniture and partitions participate in the measurements. Scoped descriptor tests clip both versions to the same three-dimensional room boundary. The complete model is evaluated separately.</p>';
  body += '<nav>' + names.map(n => link('#' + n, n + ' cluster')).join(' · ') + '</nav>';
  for (const name of names) {
    const model = read(out, name),
      survey = read(out, name + '-measure'),
      fields = read(out, name + '-fields'),
      ledger = read(out, name + '-circulation');
    const before = read(out, name + '-previous-studies'),
      after = read(out, name + '-final-studies');
    const wholeOld = read(previous, name + '-final-whole')[0],
      whole = read(out, name + '-final-whole')[0];
    const details = read(out, name + '-details'),
      components = read(out, name + '-components');
    files.push(...read(out, name + '-drawings'), ...details, ...read(out,name+'-typology-drawings'));
    body += '<section id="' + name + '"><h2>' + name + ' cluster</h2><p>' + fmt(model.removedFt3) + ' ft³ of original 2B.1 shell subtracted. ' + model.regions.length + ' occupied zones and ' + model.gardens.length + ' planted terraces or gallery segments. ' + link(name + '.json', 'Source component and material ledger') + ' · ' + link(name + '-fields.json', 'Field-by-field geometry') + ' · ' + link(name + '-circulation.json', 'Gallery, lobby and circulation footprints') + '</p>';
    const bandChecks = site.bands.filter(b => b.name === name);
    survey.checks = survey.checks.map(c => ({
      ...c,
      ...bandChecks.find(b => b.region === c.region)
    }));
    save(name + '-measure', survey);
    body += table(['Control region', 'Limit (ft)', 'Original excess (ft³)', 'Developed excess (ft³)'], bandChecks.map(b => [b.region, b.cap, fmt(b.baselineExcessFt3), fmt(b.totalExcessFt3)]));
    body += '<h3>Whole-building geometry and descriptors</h3>' + compare(wholeOld, whole);
    const keySpace=name==='Northern'?'N-07':'S-04';
    const oldRoom=before.find(v=>v.id===keySpace),newRoom=after.find(v=>v.id===keySpace);
    body+='<p>Verified floor area measures '+fmt(whole.measures.verifiedFloor)+' ft² across the revised building. The largest continuous field measures '+fmt(whole.measures.dominant)+' ft², compared with '+fmt(wholeOld.measures.dominant)+' ft² in 2B.1. In '+link('#'+keySpace,name==='Northern'?'the Northern forum':'the Southern fabrication hall')+', the double-height floor area measures '+fmt(newRoom.measures.doubleArea)+' ft², compared with '+fmt(oldRoom.measures.doubleArea)+' ft² in 2B.1.</p>';
    body += '<h3>Original spatial fields</h3>' + table(['Field', 'Parent typology', 'Architectural use', 'Clear / supported samples', 'Related room zones'], fields.map(f => [f.id, f.typology, f.use, f.cleared + ' / ' + f.bearing, f.occupiedRegions.map(r => r.id).join(', ')]));
    body += '<h3>Interior and garden perspectives</h3><div class="grid">' + details.map(d => picture(d.file, d.caption)).join('') + '</div>';
    body += '<h3>Circulation and landscape</h3><p>' + ledger.length + ' source footprints record lobby passages, elevated promenades, entrances and protected open halls. ' + (model.lift ? 'The second upper gallery has a ' + fmt(model.lift.area) + ' ft² two-stop shaft with a ' + fmt(model.lift.door) + ' ft door and modeled landings. ' : '') + 'The circulation test checks support, body clearance and successive rises. It does not certify a lift installation, accessible route, fire egress or structure.</p>';
    body += table(['Checked route', 'Traversable segment (ft)', 'Obstructed samples', 'Result'], survey.routes.map(r => [r.name, fmt(r.length), r.blocked, r.complete ? 'Continuous' : 'Partial']));
    body += table(['Bearing check', 'Supported / tested'], survey.probes.map(r => [r.name, r.supported + ' / ' + r.samples]));
    body += model.limits.map(s => '<p>' + esc(s) + '</p>').join('');
    body += '<div class="grid">' + survey.gardens.filter(g => g.camera).map(g => picture(name + '-' + g.id + '.png', g.id + ' · ' + g.title + ' · ' + fmt(g.plantingFt2) + ' ft² of beds')).join('') + '</div>';
    for (const r of survey.regions) {
      const stem = name + '-' + r.id + '-final',
        parts = model.changes.filter(c => c.region === r.id);
      body += '<article id="' + r.id + '"><h3>' + esc(r.id + ' · ' + r.title) + '</h3><p>' + esc(r.source) + ' · floor ' + fmt(r.level) + ' ft · ' + fmt(r.measured.enclosed) + ' ft² encloses usable headroom · ' + fmt(r.measured.double) + ' ft² measures at least 16 ft clear under cover.</p>';
      body += '<div class="grid">' + studyLinks(name, r) + '</div><div class="grid drawings">' + picture(stem + '-plan.svg', 'Developed occupied plan') + picture(stem + '-section.svg', 'Developed section') + '</div>';
      const local = components.find(c => c.region === r.id);
      body += '<p>' + link(local.file, 'Download this room’s clipped construction layers (GLB)') + '</p>' + table(['Physical layer', 'Volume in room extent (ft³)'], Object.entries(local.volumes).map(([k, v]) => [k, fmt(v)]));
      body += '<p>' + r.purpose.map(esc).join('. ') + '.</p><details><summary>Construction and provenance · ' + parts.length + ' elements</summary>' + table(['Element', 'Operation', 'Material', 'Volume (ft³)'], parts.map(c => [c.id, c.role, palette[c.material]?.[1] ?? c.material, fmt(c.volumeFt3)])) + '</details>';
      body += '<p>' + link(name + '-retained.glb', 'Original material retained in the developed shell') + ' · ' + link(name + '-removed.glb', 'Subtracted 2B.1 material') + ' · ' + link(name + '-adapted.glb', 'Adapted source shell') + '</p><details><summary>Before-and-after descriptor results</summary>' + compare(before.find(v => v.id === r.id), after.find(v => v.id === r.id)) + '</details></article>';
    }
    body += '</section>';
  }
  body += '<h2>Review limits</h2><p>Centralized grades await floor-by-floor architectural confirmation. Structural sizes and connections, façade performance, laboratory environmental controls, lift equipment, evacuation, drainage and saturated planting loads require engineering review. Planted terraces and the space under the suspended room retain their exterior and open-volume roles.</p><p>Local Production 2B.1 checkpoint <code>' + checkpoint + '</code>.</p>';
  fs.writeFileSync(path.join(out, 'Report.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Miami Innovation Exchange · Interior review</title><style>body{max-width:1250px;margin:40px auto;padding:0 4vw;background:#f7f5ed;color:#233430;font:16px/1.55 system-ui,sans-serif}a{color:#17645f}h2{font-size:2rem;margin:3rem 0 .5rem;border-bottom:2px solid #967944}article{border-top:1px solid #aaa99e;margin:2rem 0;padding-top:1rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}.drawings{grid-template-columns:1fr 1fr}figure{margin:12px 0}img{width:100%;background:#efece1}figcaption{font-size:.86rem}table{border-collapse:collapse;width:100%;margin:1em 0}td,th{border-bottom:1px solid #ccc9b9;padding:5px;text-align:left}th{background:#e7e4d9}details{margin:.7rem 0}summary{cursor:pointer;font-weight:600}code{overflow-wrap:anywhere}</style><main>' + body + '</main></html>');
  review.files = files;
  save('Review', review);
  console.log(files.length, 'drawings and views; review complete');
}
assemble();
