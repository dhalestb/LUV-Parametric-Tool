/**
 * Descriptor algorithm versions.
 *
 * v4.3 is the surface-based evaluation. Sequential Ascent reports verified
 * vertical gain in feet from the main entry, not a 0–100 blend. Occupiable
 * upper decks and perimeter branches still count as levels for the other
 * descriptors. v3.5 remains the voxel-based legacy.
 *
 * Open Volume v4.7.0 keeps the v4.6.0 geometric measurements: covered floor,
 * at least 7 ft height and a sampled 10 ft horizontal clear diameter. It scores
 * the largest continuous sheltered field against 400 ft² / 2,800 ft³, with the
 * covered-floor share retained as an unweighted diagnostic. Surfaces
 * open to sky are excluded. Qualifying heights receive equal credit.
 * The other descriptors stay on v4.3.0.
 */
export const DESCRIPTOR_ALGORITHM_VERSION = "v4.3.0";
export const OPEN_VOLUME_ALGORITHM_VERSION = "v4.7.0";
/** The published scoring formula retains its version. Corrected geometry has its own revision. */
export const CONTAINED_GEOMETRY_REVISION = "contained-air-v1";
export const OPEN_VOLUME_EVIDENCE_VERSION = 4;
export const VERTICAL_VOLUME_EVIDENCE_VERSION = 3;
export const CENTRALIZED_ALGORITHM_VERSION = "centralized-graph-v1.0.0";
export const LEGACY_DESCRIPTOR_ALGORITHM_VERSION = "v3.5";

export const REFINED_REVIEW_METHOD = "centralized-area-proportional-candidate-v1";
export const REFINEMENT_VERSIONS = {
  openVolume: "open-volume-proportional-candidate-v1",
  visuallyConnected: "visual-space-relationships-candidate-v1",
  circulationActivated: "circulation-gathering-access-candidate-v1",
  verticallyIntegrated: "covered-double-height-candidate-v1",
  centralized: "centralized-verified-floor-mean-v2",
} as const;
export const REFINEMENT_EVIDENCE_VERSION = "verified-architectural-evidence-v2";
// Stored Centralized reviews use the original geometry namespace.
export const REFINED_REVIEW_GEOMETRY_VERSION = "verified-architectural-evidence-v1";

export type DescriptorAlgorithmVersion =
  | (typeof REFINEMENT_VERSIONS)[keyof typeof REFINEMENT_VERSIONS]
  | typeof DESCRIPTOR_ALGORITHM_VERSION
  | typeof OPEN_VOLUME_ALGORITHM_VERSION
  | "v4.4.0"
  | "v4.5.0"
  | "v4.6.0"
  | "centralized-verified-v2.0.0"
  | "centralized-floor-v3.0.0"
  | "centralized-area-v4.0.0"
  | typeof REFINED_REVIEW_METHOD
  | typeof CENTRALIZED_ALGORITHM_VERSION
  | typeof LEGACY_DESCRIPTOR_ALGORITHM_VERSION;
