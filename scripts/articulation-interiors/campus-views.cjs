const fs = require('node:fs'),
  path = require('node:path');
const {
  out,
  previous,
  campus,
  read,
  save,
  names,
  meshes
} = require('./project.cjs');
const {
  raster,
  shape,
  limits,
  slice
} = require('../articulation-campus/drawings.cjs');
const models = names.map(n => read(out, n)),
  domains = models.map(m => m.polygon),
  [x, z, w, h] = limits(domains);
const resources = [],
  site = read(campus, 'Site'),
  court = meshes(campus, site.shared.file);
for (const [stage, folder, suffix] of [['original', previous, '-original'], ['previous', previous, ''], ['final', out, '']]) {
  const buildings = names.flatMap(n => meshes(folder, n + suffix + '.glb')),
    items = stage === 'original' ? buildings : [...buildings, ...court];
  const file = 'Campus-' + stage + '.png';
  raster(path.relative(campus, path.join(out, file)), 'Miami waterfront', stage, items, [1580, 330, -1800], [1200, 15, -2140], false, 1600, {
    lo: [x, 0, z],
    hi: [x + w, 61, z + h]
  });
  resources.push({
    file,
    caption: 'Both clusters · matched axonometric · ' + stage
  });
  if (stage !== 'final') continue;
  const plan = domains.map(d => shape([d], '#eeebe0')).join('') + slice(items, 1, 4, p => [p[0], p[2]]) + domains.map(d => shape([d], 'none', '#b28b39', 1.4)).join('');
  fs.writeFileSync(path.join(out, 'Campus-plan.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="1200" viewBox="' + [x - 8, z - 8, w + 16, h + 16].join(' ') + '"><rect x="' + (x - 8) + '" y="' + (z - 8) + '" width="' + (w + 16) + '" height="' + (h + 16) + '" fill="#f6f3eb"/>' + plan + '</svg>');
  resources.push({
    file: 'Campus-plan.svg',
    caption: 'Combined occupied ground plan and original gold perimeters'
  });
}
save('Campus-drawings', resources);
