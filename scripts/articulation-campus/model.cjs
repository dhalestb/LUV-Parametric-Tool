const fs = require('node:fs');
const path = require('node:path');
const {
  base,
  digest
} = require('../articulation-refinement-solids.cjs');
const out = path.join(base, 'production-2b/v1');
const palette = {
  retained: ['#d7cfc2', 'Existing mineral shell'],
  floor: ['#d6caba', 'Polished concrete'],
  roof: ['#e2d9c6', 'Cool metal roof'],
  wall: ['#e1d8c9', 'Lime mineral finish'],
  glass: ['#98c6c8', 'Solar-control glazing'],
  steel: ['#676d69', 'Exposed structural steel'],
  timber: ['#b58761', 'Timber lining'],
  service: ['#898c82', 'Service enclosure'],
  walk: ['#cfbf9e', 'Textured paving'],
  stair: ['#b6aa98', 'Precast tread'],
  soil: ['#72604a', 'Planting substrate'],
  leaf: ['#658465', 'Coastal planting'],
  canopy: ['#849d75', 'Raised canopy'],
  membrane: ['#606b68', 'Drainage and waterproofing'],
  guard: ['#8c9592', 'Metal balustrade']
};
function bounds(m) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i++) {
    const j = i % 3;
    lo[j] = Math.min(lo[j], m.positions[i]);
    hi[j] = Math.max(hi[j], m.positions[i]);
  }
  return {
    lo,
    hi
  };
}
function overlaps(a, b) {
  return a.lo.every((v, i) => v <= b.hi[i] && a.hi[i] >= b.lo[i]);
}
function join(meshes) {
  const positions = [],
    indices = [];
  for (const m of meshes) {
    const start = positions.length / 3;
    for (const n of m.positions) positions.push(n);
    for (const n of m.indices) indices.push(n + start);
  }
  return {
    positions,
    indices
  };
}
const r3 = n => Math.round(n * 1000) / 1000;
function writeGlb(name, items, meta, directory = out) {
  const mats = Object.keys(palette),
    data = [],
    views = [],
    accessors = [],
    meshes = [],
    nodes = [],
    groups = new Map();
  let offset = 0;
  const add = (array, target, type, componentType, count, range) => {
    const buf = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    views.push({
      buffer: 0,
      byteOffset: offset,
      byteLength: buf.length,
      target
    });
    data.push(buf);
    offset += buf.length;
    return accessors.push({
      bufferView: views.length - 1,
      componentType,
      count,
      type,
      ...range
    }) - 1;
  };
  for (const el of items) {
    if (!el.mesh.indices.length) continue;
    const key = JSON.stringify([el.space, el.role, el.material]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(el);
  }
  for (const [key, list] of groups) {
    const [space, role, material] = JSON.parse(key),
      m = join(list.map(el => el.mesh)),
      box = bounds(m);
    const positions = Float32Array.from(m.positions),
      indices = Uint32Array.from(m.indices);
    const pos = add(positions, 34962, 'VEC3', 5126, positions.length / 3, {
        min: box.lo.map(Math.fround),
        max: box.hi.map(Math.fround)
      }),
      ix = add(indices, 34963, 'SCALAR', 5125, indices.length);
    let start = 0;
    const elements = list.map(el => {
      const rec = [el.id, start, el.mesh.indices.length];
      start += el.mesh.indices.length;
      return rec;
    });
    const label = space + ' / ' + role;
    meshes.push({
      name: label,
      primitives: [{
        attributes: {
          POSITION: pos
        },
        indices: ix,
        material: mats.indexOf(material)
      }]
    });
    nodes.push({
      mesh: meshes.length - 1,
      name: label,
      extras: {
        space,
        role,
        material,
        elements
      }
    });
  }
  const children = nodes.map((_, i) => i);
  nodes.push({
    name,
    children,
    scale: [.3048, .3048, .3048],
    extras: meta
  });
  const doc = {
    asset: {
      version: '2.0',
      generator: meta.generator ?? 'The Interface / Production 2B'
    },
    scene: 0,
    scenes: [{
      nodes: [nodes.length - 1]
    }],
    nodes,
    meshes,
    materials: mats.map(id => {
      const [hex, label] = palette[id];
      const rgb = hex.slice(1).match(/../g).map(s => Math.pow(parseInt(s, 16) / 255, 2.2));
      return {
        name: label,
        doubleSided: true,
        ...(id === 'glass' ? {
          alphaMode: 'BLEND'
        } : {}),
        pbrMetallicRoughness: {
          baseColorFactor: [...rgb, id === 'glass' ? .42 : 1],
          metallicFactor: id === 'steel' ? .55 : .02,
          roughnessFactor: id === 'glass' ? .2 : .78
        }
      };
    }),
    bufferViews: views,
    accessors,
    buffers: [{
      byteLength: offset
    }]
  };
  const raw = Buffer.from(JSON.stringify(doc)),
    json = Buffer.alloc(Math.ceil(raw.length / 4) * 4, 32);
  raw.copy(json);
  const header = Buffer.alloc(20),
    bin = Buffer.alloc(8);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + offset, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16);
  bin.writeUInt32LE(offset);
  bin.write('BIN\0', 4);
  const file = name + '.glb',
    bytes = Buffer.concat([header, json, bin, ...data]);
  fs.mkdirSync(directory, {
    recursive: true
  });
  fs.writeFileSync(path.join(directory, file), bytes);
  return {
    file,
    sha256: digest(bytes),
    triangles: items.reduce((s, e) => s + e.mesh.indices.length / 3, 0),
    groups: groups.size
  };
}
function readGlb(file) {
  const bytes = fs.readFileSync(path.join(out, file)),
    length = bytes.readUInt32LE(12),
    doc = JSON.parse(bytes.toString('utf8', 20, 20 + length)),
    bin = bytes.subarray(28 + length);
  return {
    doc,
    bin
  };
}
module.exports = {
  out,
  palette,
  bounds,
  overlaps,
  join,
  r3,
  writeGlb,
  readGlb
};
