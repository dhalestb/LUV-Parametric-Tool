import type { DescriptorResult } from "./objDescriptorAnalysis";
import type { gatheringComparison } from "./gatheringComparison";
import { presentLayers, type PresentationOptions } from "./presentEvidence";
import { nonEmptyLayers } from "./v4/evidence";

/** The comparison viewer and criteria sheet share the same measured evidence. */
export function comparisonLayers(
  descriptor: DescriptorResult | undefined,
  floors: ReturnType<typeof gatheringComparison>,
  areaComparison: boolean,
  options: PresentationOptions,
  hidden: readonly string[] = [],
) {
  if (!descriptor) return [];
  const recorded = descriptor.evidence?.layers ?? [];
  const useFloorLeaders = options.componentFocus === "Gathering area" ||
    (areaComparison && options.componentFocus === "all");
  const source = floors && useFloorLeaders
    ? [...floors.layers, ...(descriptor.gatheringApproachLayers ?? []),
       ...recorded.filter(layer => layer.id !== "ce-gathering" && layer.id !== "ce-approaches")]
    : recorded;
  return nonEmptyLayers(presentLayers(source, descriptor.id, options))
    .filter(layer => !hidden.includes(layer.id));
}
