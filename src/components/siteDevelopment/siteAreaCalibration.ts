import { polygonArea, type Point, type Polygon } from './geometry';
import type { SiteDevelopmentProject } from './types';
import type { HeightRecord } from '../polygonExperiment/SiteRulePanel';

export type SiteAreaCalibration = {
  targetAreaFeet2: number;
  previousAreaFeet2: number;
  previousModelFeetPerUnit: number;
  modelFeetPerUnit: number;
  linearFactor: number;
  reference: string;
};

export const scaleSiteRing = (ring: Polygon, factor: number): Polygon => ring.map(([x, z]) => [x * factor, z * factor]);

/** Calibrate the imported site and its drawn plan geometry, never completed architecture.
 * Architectural dimensions, heights, setbacks and corridor clear widths remain in feet.
 */
export function calibrateSiteArea(project: SiteDevelopmentProject, footprint: Polygon, targetAreaFeet2: number, reference: string) {
  const previousAreaFeet2 = polygonArea(footprint);
  const previousModelFeetPerUnit = project.import.modelFeetPerUnit ?? project.coordinates.feetPerModel;
  if (![previousAreaFeet2, targetAreaFeet2, previousModelFeetPerUnit].every(v => Number.isFinite(v) && v > 0)) {
    throw Error('A positive measured site area, target area and model scale are required.');
  }
  const linearFactor = Math.sqrt(targetAreaFeet2 / previousAreaFeet2);
  if (Math.abs(linearFactor - 1) < 1e-10) return project;
  const next = structuredClone(project);
  const point = ([x, z]: Point): Point => [x * linearFactor, z * linearFactor];
  const ring = (p: Polygon) => scaleSiteRing(p, linearFactor);
  for (const zone of [...next.zones, ...next.exclusions]) {
    zone.polygon = ring(zone.polygon);
    const withHoles = zone as typeof zone & { holes?: Polygon[] };
    if (withHoles.holes) withHoles.holes = withHoles.holes.map(ring);
  }
  next.anchors.forEach(a => { a.point = point(a.point); });
  next.arrivals.forEach(a => { a.point = point(a.point); });
  next.corridors.forEach(c => { c.points = ring(c.points); });
  const withReserves = next as typeof next & { reservedAreas?: { polygon: Polygon }[] };
  withReserves.reservedAreas?.forEach(r => { r.polygon = ring(r.polygon); });
  next.import.modelFeetPerUnit = previousModelFeetPerUnit * linearFactor;
  next.import.areaCalibration = { targetAreaFeet2, previousAreaFeet2, previousModelFeetPerUnit,
    modelFeetPerUnit: next.import.modelFeetPerUnit, linearFactor, reference };
  // Historical alternatives are recoverable, but no longer placed on this footprint.
  next.alternatives = next.alternatives.map(a => ({ ...a, stale: true, staleReason: 'Site area calibrated; regenerate for the resized site.' }));
  next.activeAlternativeId = null;
  return next;
}

/** Append calibrated copies; retain the original height records for old saved studies. */
export function calibratedHeightRecords(records: HeightRecord[], before: SiteDevelopmentProject, after: SiteDevelopmentProject) {
  const factor = after.import.areaCalibration?.linearFactor;
  if (before === after || !factor) return records;
  const additions: HeightRecord[] = [];
  for (const zone of before.zones) {
    const source = { zoneId: zone.id, polygon: zone.polygon, coordinates: before.coordinates };
    const old = records.slice().reverse().find(r => JSON.stringify(r.source) === JSON.stringify(source));
    const nextZone = after.zones.find(z => z.id === zone.id);
    if (!old || !nextZone) continue;
    const scale = (p: number[][]) => scaleSiteRing(p as Polygon, factor);
    const next = { ...old, source: { ...source, polygon: nextZone.polygon }, regions: old.regions.map(r => ({
      ...r, polygon: scale(r.polygon), ...(r.contours ? { contours: r.contours.map(scale) } : {}),
    })) };
    if (!records.some(r => JSON.stringify(r.source) === JSON.stringify(next.source))) additions.push(next);
  }
  return [...records, ...additions];
}
