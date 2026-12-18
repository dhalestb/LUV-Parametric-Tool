import {recoverWorkspaceSettings,savedWallsVisible} from "./workspace-rules/saved-workspace-settings";
import { readFileSync } from 'node:fs';
import type { AmphitheaterResult,AmphitheaterRequest } from './amphitheaterInteractiveTypes';
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  arrangeOfficeLetters,
  buildOpenHallGuideLetters,
  officePlanReady,
  planOfficeWorkspace,
} from "./officeWorkspaceRules";
import {
  ARCHITECTURAL_GENERATION_RULESET_ID,
  ARCHITECTURAL_GENERATION_RULESET_VERSION,
  LETTER_ARRANGEMENT_RULESET_ID,
  LETTER_ARRANGEMENT_RULESET_VERSION,
  WORKSPACE_DEFAULT_FIELDS,
  WORKSPACE_TYPOLOGIES,
  buildArchitecturalGenerationReport,
  buildLetterArrangementReport,
  workspaceDualReports,
} from "./workspaceDualRulesets";
import type { IntersectionPlacement } from "./architecturalConnections";

function letter(letter: "L" | "U" | "V", x = 0, y = 0, z = 0): IntersectionPlacement {
  return {
    letter, x, y, z, rx: 0, ry: 0, rz: 0, scale: 3, scaleX: 1, scaleY: 1, scaleZ: 1,
  } as IntersectionPlacement;
}

describe("workspace dual rulesets", () => {
  const request: AmphitheaterRequest = { generator:"workspace-ten-rule",field:{width:60,depth:60,height:40},
    preferredFeet:11,population:"auto",source:[],sourceId:"test",sourceName:"Test study" };
  it("recovers the saved pitch and roof L size when older Hall requests omit the controls", () => {
    const workspaceTypology="open-hall-workspace";
    const workspacePlan=planOfficeWorkspace(workspaceTypology,0,[0,0,0],
      {...request.field,columnGridSpacing:20,roofSizing:"fixed",roofGuideSize:7});
    const archived={...request,workspaceTypology,workspacePlan} as const;
    const restored=recoverWorkspaceSettings(archived);
    assert.equal(restored.request.openHall?.columnGridSpacing,20);
    assert.equal(restored.request.openHall?.roofSizing,"fixed");
    assert.equal(restored.request.openHall?.roofGuideSize,7);
    assert.deepEqual(restored.notes,[]);
    assert.ok(!("openHall" in archived));
    const explicit={columnGridSpacing:18,roofSizing:"pillar",roofGuideSize:5} as const;
    assert.deepEqual(recoverWorkspaceSettings({...archived,openHall:explicit}).request.openHall,explicit);
  });
  it("restores an Undulating study's recorded tier spacing and explains unavailable legacy settings", () => {
    const workspaceTypology="folded-undulating-work-surface";
    const workspacePlan=planOfficeWorkspace(workspaceTypology,0,[0,0,0],
      {...request.field,undulatingColumnGridSpacing:15,undulatingPlateOffset:6,undulatingCutSeed:19});
    const restored=recoverWorkspaceSettings({...request,workspaceTypology,workspacePlan});
    assert.equal(restored.request.undulatingColumnGridSpacing,15);
    assert.equal(restored.request.undulatingPlateOffset,6);
    const legacy=recoverWorkspaceSettings({...request,workspaceTypology});
    assert.equal(legacy.request.undulatingPlateOffset,4);
    assert.ok(legacy.notes.some(note=>note.includes("no recorded tier interval")));
  });
  it("shows joined walls and honors a saved visibility choice for separate walls in comparisons", () => {
    for(const joined of [false,true]) for(const shown of [false,true]){
      const settings:Partial<AmphitheaterRequest>[]=[
        {workspaceTypology:"open-hall-workspace",openHall:{joinWalls:joined,perimeterWalls:shown}},
        {workspaceTypology:"flat-deep-plan-plate",flatPlate:{joinWalls:joined,showWalls:shown}},
        {workspaceTypology:"cascaded-terraced-plates",cascadeJoinWalls:joined,cascadeShowWalls:shown},
      ];
      for(const flags of settings)assert.equal(savedWallsVisible({request:{...request,...flags}}),joined||shown);
    }
  });
  it("exposes five typologies × two versioned rulesets", () => {
    assert.equal(WORKSPACE_TYPOLOGIES.length, 5);
    assert.equal(LETTER_ARRANGEMENT_RULESET_ID, "workspace-letter-arrangement");
    assert.equal(ARCHITECTURAL_GENERATION_RULESET_ID, "workspace-architectural-generation");
    assert.equal(LETTER_ARRANGEMENT_RULESET_VERSION, "1.2.0");
    assert.equal(ARCHITECTURAL_GENERATION_RULESET_VERSION, "1.2.0");
  });

  it("Open Hall dual bindings are exactly ten per stage", () => {
    const plan = planOfficeWorkspace("open-hall-workspace", 0, [0, 0, 0], WORKSPACE_DEFAULT_FIELDS["open-hall-workspace"]);
    const dual = workspaceDualReports(plan);
    assert.equal(dual.letterArrangement.rules.length, 10);
    assert.equal(dual.architecturalGeneration.rules.length, 10);
  });

  const expectedVersions = {
    "open-hall-workspace": "1.6.0",
    "flat-deep-plan-plate": "2.2.0",
    "cascaded-terraced-plates": "3.37.0",
    "void-edge-workspace": "2.21.0",
    "folded-undulating-work-surface": "1.28.0",
  };

  for (const [typology] of WORKSPACE_TYPOLOGIES) {
    it(`builds dual reports for ${typology} inside its default field`, () => {
      const field = WORKSPACE_DEFAULT_FIELDS[typology];
      const plan = planOfficeWorkspace(typology, 0, [0, 0, 0], field);
      assert.ok(officePlanReady(plan), plan.checks.filter((c) => c.status !== "pass").map((c) => `${c.label}:${c.status}`).join("; "));
      const dual = workspaceDualReports(plan);
      assert.equal(dual.letterArrangement.stage, "letter-arrangement");
      assert.equal(dual.architecturalGeneration.stage, "architectural-generation");
      assert.equal(dual.letterArrangement.typology, typology);
      assert.equal(dual.architecturalGeneration.typology, typology);
      assert.equal(dual.letterArrangement.rulesetVersion, expectedVersions[typology]);
      assert.equal(dual.architecturalGeneration.rulesetVersion, expectedVersions[typology]);
      assert.notEqual(dual.letterArrangement.overall, "fail");
      assert.notEqual(dual.architecturalGeneration.overall, "fail");
    });
  }

  it("fails letter arrangement on non-orthogonal Open Hall rotation", () => {
    const plan = planOfficeWorkspace("open-hall-workspace", 7, [0, 0, 0], WORKSPACE_DEFAULT_FIELDS["open-hall-workspace"]);
    const letterReport = buildLetterArrangementReport(plan);
    const rotation = letterReport.rules.find((rule) => /Orthogonal footprint/i.test(rule.title));
    assert.ok(rotation);
    assert.equal(rotation!.status, "fail");
    assert.equal(letterReport.overall, "fail");
  });

  it("fails field containment when the selected field is too small", () => {
    // Open Hall needs ≥10 ft mezzanine bands with 20–40% opening; default 40×40 fits, 20³ cannot.
    const plan = planOfficeWorkspace("open-hall-workspace", 0, [0, 0, 0], WORKSPACE_DEFAULT_FIELDS["open-hall-workspace"]);
    assert.ok(officePlanReady(plan));
    const crampedHall = planOfficeWorkspace("open-hall-workspace", 0, [0, 0, 0], { width: 20, depth: 20, height: 20 });
    assert.equal(officePlanReady(crampedHall), false);
    const width = crampedHall.checks.find((check) => check.label === "Mezzanine platform width");
    const opening = crampedHall.checks.find((check) => check.label === "Mezzanine opening");
    assert.ok(width?.status === "fail" || opening?.status === "fail", `expected mezz width or opening fail; width=${width?.status} opening=${opening?.status}`);
    const cramped = planOfficeWorkspace("cascaded-terraced-plates", 0, [0, 0, 0], { width: 20, depth: 20, height: 20 });
    assert.deepEqual(WORKSPACE_DEFAULT_FIELDS["flat-deep-plan-plate"], { width: 20, depth: 60, height: 20 });
    const arch = buildArchitecturalGenerationReport(plan);
    assert.ok(arch.rules.some((rule) => /Field containment/i.test(rule.title)));
    assert.ok(cramped.checks.some((check) => check.label === "Field envelope"));
  });

  it("arranges the invented Open Hall L guide set", () => {
    const field = WORKSPACE_DEFAULT_FIELDS["open-hall-workspace"];
    const source = buildOpenHallGuideLetters({ ...field, columnSize: 2, floorMezzGuideSize: 11, wallGuideSize: 9, roofGuideSize: 6 }, [0, 0, 0]);
    const arranged = arrangeOfficeLetters(source, "open-hall-workspace", 12, [0, 0, 0], { ...field, columnSize: 2, floorMezzGuideSize: 11, wallGuideSize: 9, roofGuideSize: 6 });
    assert.equal(arranged.placements.length, source.length);
    assert.ok(arranged.officePlan);
    const vocab = arranged.officePlan!.checks.find((check) => check.label === "Letter variations");
    assert.ok(vocab);
    assert.equal(vocab!.status, "pass");
    assert.match(vocab!.detail, /L guides only/i);
    assert.ok(arranged.placements.every((p) => p.letter === "L"));
  });

  it("keeps Open Hall guide letters inside the field", () => {
    const field = WORKSPACE_DEFAULT_FIELDS["open-hall-workspace"];
    const source = buildOpenHallGuideLetters({ ...field, preferredFeet: 13, floorMezzGuideSize: 13, mezzanineFaces: 2 }, [0, 0, 0]);
    const arranged = arrangeOfficeLetters(source, "open-hall-workspace", 12, [0, 0, 0], { ...field, preferredFeet: 13, floorMezzGuideSize: 13, mezzanineFaces: 2 });
    assert.equal(arranged.placements.length, source.length);
    const inside = arranged.officePlan!.checks.find((check) => check.label === "Letters inside field");
    assert.equal(inside?.status, "pass");
    for (const p of arranged.placements) {
      const hx = field.width / 2, hy = field.depth / 2;
      assert.ok(Math.abs(p.x) < hx);
      assert.ok(Math.abs(p.y) < hy);
    }
  });

  it("fails vocabulary when Open Hall has non-L letters", () => {
    const source = [letter("U", 0, 0), letter("U", 1, 0)];
    const arranged = arrangeOfficeLetters(source, "open-hall-workspace", 12, [0, 0, 0], WORKSPACE_DEFAULT_FIELDS["open-hall-workspace"]);
    assert.equal(arranged.placements.length, 2);
    const vocab = arranged.officePlan!.checks.find((check) => check.label === "Letter variations");
    assert.equal(vocab!.status, "fail");
    const letterReport = buildLetterArrangementReport(arranged.officePlan!);
    assert.equal(letterReport.overall, "fail");
  });

  it("does not claim unverified when a measured check fails", () => {
    const plan = planOfficeWorkspace("void-edge-workspace", 11, [0, 0, 0], WORKSPACE_DEFAULT_FIELDS["void-edge-workspace"]);
    const failed = plan.checks.filter((check) => check.status === "fail");
    assert.ok(failed.length >= 1);
    assert.equal(plan.checks.filter((check) => check.status === "unverified").length, 0);
  });
});

describe("previously saved 1.2.0 Workspace reports", () => {
  for (const typology of ["cascaded-terraced-plates","folded-undulating-work-surface"] as const) {
    it("retains the saved rule IDs, titles and version for " + typology, () => {
      const file = "data/presentation-review/v1/new-workspace-" + typology + ".json";
      const saved: AmphitheaterResult = JSON.parse(readFileSync(file, "utf8"));
      assert.ok(saved.request.workspacePlan);
      const legacy = workspaceDualReports(saved.request.workspacePlan, true);
      for (const [report, archived] of [
        [legacy.letterArrangement, saved.letterArrangementReport],
        [legacy.architecturalGeneration, saved.architecturalGenerationReport],
      ] as const) {
        assert.ok(archived);
        assert.equal(report.rulesetId, archived.rulesetId);
        assert.equal(report.rulesetVersion, archived.rulesetVersion);
        assert.deepEqual(report.rules.map(rule=>rule.title), archived.rules.map(rule=>rule.title));
      }
    });
  }
});
