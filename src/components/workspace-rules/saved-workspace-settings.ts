import type { AmphitheaterRequest } from "../amphitheaterInteractiveTypes";
import type { Pt } from "./contracts";

export function savedWallsVisible({request}:{request:AmphitheaterRequest}) {
  switch (request.workspaceTypology) {
    case "open-hall-workspace": return request.openHall?.joinWalls === true || request.openHall?.perimeterWalls !== false;
    case "flat-deep-plan-plate": return request.flatPlate?.joinWalls === true || request.flatPlate?.showWalls !== false;
    case "cascaded-terraced-plates": return request.cascadeJoinWalls === true || request.cascadeShowWalls !== false;
    default: return true;
  }
}

/** Read the settings of a saved study without modifying its request or mesh. */
export function recoverWorkspaceSettings(saved: AmphitheaterRequest): {request:AmphitheaterRequest;notes:string[]} {
  const notes: string[] = [];
  if (saved.workspaceTypology === "folded-undulating-work-surface" &&
      (saved.letterArrangementRulesetVersion === "1.2.0" || saved.rulesetVersion === "1.2.0/1.2.0"))
    return {request:saved,notes};
  const plan = saved.workspacePlan;
  const checks = plan?.checks ?? [];
  const grid = checks.find(c => c.label === "Column grid")?.detail ?? "";
  const hall = saved.workspaceTypology === "open-hall-workspace";
  function pitch() {
    const requested = grid.match(/([\d.]+) ft selected/i) ?? grid.match(/\bat ([\d.]+) ft spacing/i);
    if (requested && Number(requested[1]) > 0) return Number(requested[1]);
    const points: Pt[] = (plan?.slots ?? []).filter(s => hall ? s.openHallRole === "column" : s.undulatingPlateRole === "column").map(s => [s.x,s.y]);
    if (!points.length && grid) {
      // Early halls stored the square column solids before column guides existed.
      for (const p of plan?.plates ?? []) {
        if (!/^column-\d+$/.test(p.id) || p.polygon.length !== 4) continue;
        const [a,,c] = p.polygon;
        points.push([(a[0]+c[0])/2,(a[1]+c[1])/2]);
      }
    }
    let nearest = Infinity;
    for (const [i,a] of points.entries()) for (let j=i+1;j<points.length;j++) {
      const b = points[j];
      const distance = Math.hypot(a[0]-b[0],a[1]-b[1]);
      if (distance > 1e-6) nearest = Math.min(nearest,distance);
    }
    if (Number.isFinite(nearest)) return Number(nearest.toFixed(8));
    const measured = grid.match(/\(([\d.]+)\s*×\s*[\d.]+ ft\)/) ?? grid.match(/at ([\d.]+) ft on center/i);
    if (measured && Number(measured[1]) > 0) return Number(measured[1]);
    notes.push("The saved study has no recoverable column pitch. The grid control uses its historical 20 ft default.");
    return 20;
  }
  if (hall) {
    const options = saved.openHall;
    const roof = plan?.slots.find(s => s.openHallRole === "roof");
    const evidence = checks.find(c => c.label === "Skylight bays")?.detail ?? "";
    const roofSizing = options?.roofSizing ?? (/pillar-edge mode/i.test(evidence) ? "pillar" : "fixed");
    if (!options?.roofSizing && !roof && options?.roofGuideSize === undefined)
      notes.push("This study predates roof L sizing. The fixed-size control uses the historical 6 ft guide.");
    return {request: {...saved,openHall: {...options,roofSizing,
      roofGuideSize: options?.roofGuideSize ?? (roofSizing === "fixed" ? roof?.scale : undefined) ?? 6,
      columnGridSpacing: options?.columnGridSpacing ?? pitch()}},notes};
  }
  if (saved.workspaceTypology === "folded-undulating-work-surface") {
    let interval = saved.undulatingPlateOffset;
    if (interval === undefined) {
      const recorded = checks.map(c => c.detail).join(" ").match(/at ([\d.]+) ft intervals?/i);
      const levels = [...new Set(plan?.slots.filter(s => s.undulatingPlateRole === "offset" || s.undulatingPlateRole === "ground").map(s => s.z))].sort((a,b) => a-b);
      const steps = levels.slice(1).map((z,i) => z-levels[i]).filter(n => n > 1e-6);
      interval = recorded ? Number(recorded[1]) : steps.length ? Number(Math.min(...steps).toFixed(8)) : 4;
      if (!recorded && !steps.length) notes.push("This study has no recorded tier interval. The control uses the historical 4 ft spacing.");
    }
    return {request: {...saved,undulatingColumnGridSpacing:saved.undulatingColumnGridSpacing ?? pitch(),undulatingPlateOffset:interval},notes};
  }
  return {request:saved,notes};
}
/** A draft keeps the saved version, generating seed and receiving slots together. */
export function savedTierOrigin(request:AmphitheaterRequest) {
 const {workspaceTypology,workspacePlan,undulatingCutSeed,letterArrangementRulesetVersion,rulesetVersion}=request;
 if(workspaceTypology==="cascaded-terraced-plates" || workspaceTypology==="folded-undulating-work-surface")
  return {workspaceTypology,workspacePlan,undulatingCutSeed,letterArrangementRulesetVersion,rulesetVersion};
}
