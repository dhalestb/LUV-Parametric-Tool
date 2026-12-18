const {
  stations,
  chains,
  ribbon,
  disk,
  polygonBox
} = require('../articulation-source/plan.cjs');
function gardens(ctx) {
  const {
    f,
    m,
    emit
  } = ctx;
  for (const s of m.surfaces.filter(s => s.category === 'elevated exterior gallery')) {
    const original = f.rings(s.rings),
      edge = f.inset(original, -.29);
    const garden = f.cut(edge, ctx.obstacles(s.level, 5));
    const runs = chains(stations(f.contours(garden), 2), 2.55, 2).filter(run => run.length >= 4);
    const record = {
      id: 'G' + String(ctx.gardens.length + 1).padStart(2, '0'),
      source: s.source,
      title: 'Second-floor promenade garden',
      level: s.level,
      sector: 'landscape',
      beds: [],
      cameras: []
    };
    for (const [j, run] of runs.entries()) {
      for (let k = 0; k < run.length; k += 15) {
        const seg = run.slice(k, k + 12);
        if (seg.length < 4) continue;
        const bed = f.clip(garden, ribbon(f, seg, () => .10, row => Math.min(.65, .10 + 3.65 / row.w)));
        if (bed.area() < 10) continue;
        const label = j + '-' + k,
          soil = f.inset(bed, -.21);
        emit(record, 'stone planter edge ' + label, 'clay', f.cut(bed, soil), s.level + .015, 1.42);
        emit(record, 'drainage layer ' + label, 'membrane', soil, s.level + .025, .26);
        emit(record, 'planting soil ' + label, 'soil', soil, s.level + .285, .99);
        record.beds.push({
          area: soil.area(),
          rings: f.contours(soil),
          substrateFeet: .99
        });
        for (let h = 1; h < seg.length - 1; h += 2) {
          const row = seg[h],
            p = row.point(.10 + Math.min(.24, 1.4 / row.w)),
            rad = Math.min(1.25, row.w * .17);
          emit(record, 'understory ' + label + '-' + h, 'groundcover', f.clip(soil, disk(f, p, rad, 9)), s.level + 1.26, .44 + h % 3 * .16);
          if (h % 6 !== 1 || seg.length < 6) continue;
          const height = 4.4;
          emit(record, 'clustered stem ' + label + '-' + h, 'timber', disk(f, p, .19, 8), s.level + 1.24, height);
          for (let fan = 0; fan < 7; fan++) {
            const angle = (fan + .25 * h) * 2 * Math.PI / 7,
              dx = Math.cos(angle),
              dz = Math.sin(angle),
              leaf = {
                positions: [],
                indices: [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]
              };
            const leafTip = Math.min(3.7, Math.max(1.7, row.w * .30)),
              y = s.level + height + 1.22;
            leaf.positions = [p[0], y, p[1], p[0] + dx * leafTip * .55 - dz * .4, y + .62, p[1] + dz * leafTip * .55 + dx * .4, p[0] + dx * leafTip * .62, y + .9, p[1] + dz * leafTip * .62, p[0] + dx * leafTip * .55 + dz * .4, y + .62, p[1] + dz * leafTip * .55 - dx * .4, p[0] + dx * leafTip, y - .44, p[1] + dz * leafTip];
            ctx.foliage(record, 'frond ' + label + '-' + h + '-' + fan, leaf);
          }
        }
        const mid = seg[Math.floor(seg.length / 2)],
          bp = mid.point(.86);
        emit(record, 'seat plinth ' + label, 'wall', f.clip(garden, polygonBox(f, mid.ax, mid.u, mid.lo + mid.w * .83, 5, 1.35)), s.level + .03, 1.22);
        emit(record, 'timber seat ' + label, 'ash', f.clip(garden, polygonBox(f, mid.ax, mid.u, mid.lo + mid.w * .83, 5.6, 1.68)), s.level + 1.25, .19);
        const a = seg[0].point(.84);
        record.cameras.push({
          eye: [a[0], s.level + 5.2, a[1]],
          at: [bp[0], s.level + 2.4, bp[1]]
        });
      }
    }
    if (record.beds.length) ctx.gardens.push(record);
  }
}
module.exports = {
  gardens
};
