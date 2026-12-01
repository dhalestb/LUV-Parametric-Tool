import { Vector3, type Box3 } from 'three';

export const views = ["SW Iso", "NW Iso", "SE Iso", "NE Iso", "Plan", "Section"] as const;
export type View = (typeof views)[number];
export const DEFAULT_VIEW: View = "SE Iso";

export function hybridCameraFrame(bounds: Box3, view: View, size: { width: number; height: number }) {

  const center = bounds.getCenter(new Vector3());
  const dimensions = bounds.getSize(new Vector3());
  const span = Math.max(dimensions.length(), 0.01);
  // The preview uses Y-up. North is -Z, matching the generator's +Y in Z-up.
  const sight = view === "Plan" ? new Vector3(0, 1, 0)
    : view === "Section" ? new Vector3(-1, 0, 0)
    : new Vector3(view.includes("E") ? 1 : -1, 1, view.includes("N") ? -1 : 1).normalize();
  const up = view === "Plan" ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
  const right = new Vector3().crossVectors(up, sight).normalize();
  const vertical = new Vector3().crossVectors(sight, right);
  const extent = (axis: Vector3) => Math.abs(axis.x) * dimensions.x + Math.abs(axis.y) * dimensions.y + Math.abs(axis.z) * dimensions.z;
  const zoom = 0.82 * Math.min(size.width / Math.max(extent(right), span * 0.01), size.height / Math.max(extent(vertical), span * 0.01));
  const position = center.clone().addScaledVector(sight, 2 * span);
  return { center, span, up, zoom, position };
}
