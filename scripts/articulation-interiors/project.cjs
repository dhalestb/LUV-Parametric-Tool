const fs = require('node:fs');
const path = require('node:path');
const {
  base,
  digest
} = require('../articulation-refinement-solids.cjs');
const {
  out: campus,
  palette
} = require('../articulation-campus/model.cjs');
const {
  elements
} = require('../articulation-campus/inspect.cjs');
const previous = path.join(base, 'production-2b1/v1');
const out = path.join(base, 'production-2b2/v2');
const checkpoint = 'b6428fe39518e3590b3621aa2996cb39a2119c70';
const read = (directory, file) => JSON.parse(fs.readFileSync(path.join(directory, file + '.json')));
const save = (file, data) => fs.writeFileSync(path.join(out, file + '.json'), JSON.stringify(data));
const meshes = (directory, file) => elements(path.relative(campus, path.join(directory, file)));
const hash = file => digest(fs.readFileSync(file));
const names = ['Northern', 'Southern'];
Object.assign(palette, {
  terrazzo: ['#d0c4ad', 'Honed shell terrazzo'],
  resin: ['#b1c2b9', 'Seamless resin floor'],
  ash: ['#c89d70', 'Quarter-sawn ash'],
  acoustic: ['#a98970', 'Acoustic wood fibre'],
  partition: ['#dedcd2', 'Mineral partition'],
  graphite: ['#4e5758', 'Graphite-coated metal'],
  light: ['#fff1cf', 'Linear luminaire'],
  clay: ['#b0765b', 'Terracotta paver'],
  fabric: ['#647d81', 'Upholstered seating'],
  sample: ['#b9a997', 'Material samples'],
  groundcover: ['#759456', 'Low groundcover'],
  frond: ['#447c64', 'Palm and understory foliage']
});
module.exports = {
  out,
  previous,
  campus,
  checkpoint,
  read,
  save,
  meshes,
  hash,
  names,
  palette
};
