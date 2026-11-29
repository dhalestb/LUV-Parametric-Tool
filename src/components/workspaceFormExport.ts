import type { AmphitheaterResult, ProofMesh } from "./amphitheaterInteractiveTypes";

export function formExportMeshes(result: AmphitheaterResult) {
  const parts: { id: string; mesh: ProofMesh }[] = [{ id: "architecture", mesh: result.architecture }];
  if (result.generator !== "workspace-ten-rule") return parts;
  const { request } = result;

  if (request.workspaceTypology === "void-edge-workspace" && request.voidEdgeJoinShell === false) {
    // The split main mesh already contains every slab and column.
    for (const layer of result.workspaceLayers ?? []) {
      if (layer.role === "support" || layer.role === "wall") parts.push(layer);
    }
  }

  const separatePerimeter =
    (request.workspaceTypology === "open-hall-workspace" && !request.openHall?.joinWalls) ||
    (request.workspaceTypology === "flat-deep-plan-plate" && !request.flatPlate?.joinWalls) ||
    (request.workspaceTypology === "cascaded-terraced-plates" && !request.cascadeJoinWalls);
  if (separatePerimeter) {
    const walls = result.perimeterWalls ?? result.components?.find(part => part.id === "workspace-walls")?.mesh;
    if (walls?.indices.length) parts.push({ id: "perimeter-walls", mesh: walls });
  }
  return parts;
}
