const {
  readGlb
} = require('./model.cjs');
function elements(file) {
  const {
    doc,
    bin
  } = readGlb(file);
  function read(i) {
    const a = doc.accessors[i],
      v = doc.bufferViews[a.bufferView],
      size = a.type === 'VEC3' ? 3 : 1,
      offset = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const Type = {
      5126: Float32Array,
      5125: Uint32Array,
      5123: Uint16Array
    }[a.componentType];
    if (!Type) throw Error('Unknown accessor');
    return new Type(bin.buffer, offset, a.count * size);
  }
  const items = [];
  for (const node of doc.nodes.filter(n => n.mesh != null)) {
    const pr = doc.meshes[node.mesh].primitives[0],
      positions = read(pr.attributes.POSITION),
      indices = read(pr.indices);
    for (const [id, offset, count] of node.extras.elements) {
      const ix = indices.subarray(offset, offset + count);
      let lo = Infinity,
        hi = -1;
      for (const x of ix) {
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
      if (hi < lo) continue;
      items.push({
        id,
        space: node.extras.space,
        material: node.extras.material,
        role: node.extras.role,
        mesh: {
          positions: positions.subarray(3 * lo, 3 * hi + 3),
          indices: Uint32Array.from(ix, v => v - lo)
        }
      });
    }
  }
  return items;
}
module.exports = {
  elements
};
