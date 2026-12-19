/**
 * Canonical workspace ruleset catalog: five typologies × two stages
 * (letter arrangement + architectural generation) = ten rulesets.
 * Replaces the former Horizontal/Vertical ten-rule Word-document catalog.
 */

import type { WorkspaceTypology } from "./workspaceDualRulesets";
import { reportRules as flatDeepPlanPlateRules } from "./workspace-rules/flat-deep-plan-plate.report";
import { reportRules as openHallRules } from "./workspace-rules/open-hall-workspace.report";
import { reportRules as voidEdgeRules } from "./workspace-rules/void-edge-workspace.report";
import { reportRules as cascadeRules } from "./workspace-rules/cascaded-terraced-plates.report";
import { reportRules as undulatingRules } from "./workspace-rules/folded-undulating-work-surface.report";
import {
  WORKSPACE_TYPOLOGIES,
  workspaceTypologyName,
} from "./workspaceDualRulesets";

export type WorkspaceRuleSectionId =
  | "open-hall-letter"
  | "open-hall-architecture"
  | "flat-deep-letter"
  | "flat-deep-architecture"
  | "cascaded-letter"
  | "cascaded-architecture"
  | "void-edge-letter"
  | "void-edge-architecture"
  | "undulating-letter"
  | "undulating-architecture";

export type WorkspaceRuleSection = {
  id: WorkspaceRuleSectionId;
  typology: WorkspaceTypology | string;
  stage: "letter-arrangement" | "architectural-generation";
  /** @deprecated use stage — kept so older callers reading axis still compile */
  axis: "letter-arrangement" | "architectural-generation";
  title: string;
  rulesetId: string;
  rulesetVersion: string;
  requirements: string[];
  checkLabels: string[];
};

const describeRules = (bindings: { title: string; requirements: string[] }[]) =>
  bindings.map(({ title, requirements }) => [`${title}.`, ...requirements].join(" "));

export const WORKSPACE_RULE_SECTIONS: WorkspaceRuleSection[] = [
  {
    id: "open-hall-letter",
    typology: "open-hall-workspace",
    stage: "letter-arrangement",
    axis: "letter-arrangement",
    title: "Open Hall · Letter arrangement",
    rulesetId: "open-hall-workspace/letter-arrangement",
    rulesetVersion: openHallRules.version,
    requirements: describeRules(openHallRules.letterBindings),
    checkLabels: openHallRules.letterBindings.flatMap(({ labels }) => labels),
  },
  {
    id: "open-hall-architecture",
    typology: "open-hall-workspace",
    stage: "architectural-generation",
    axis: "architectural-generation",
    title: "Open Hall · Architectural generation",
    rulesetId: "open-hall-workspace/architectural-generation",
    rulesetVersion: openHallRules.version,
    requirements: describeRules(openHallRules.architectureBindings),
    checkLabels: openHallRules.architectureBindings.flatMap(({ labels }) => labels),
  },
  {
    id: "flat-deep-letter",
    typology: "flat-deep-plan-plate",
    stage: "letter-arrangement",
    axis: "letter-arrangement",
    title: "Flat-Deep Plan Plate · Letter arrangement",
    rulesetId: "flat-deep-plan-plate/letter-arrangement",
    rulesetVersion: flatDeepPlanPlateRules.version,
    requirements: describeRules(flatDeepPlanPlateRules.letterBindings),
    checkLabels: flatDeepPlanPlateRules.letterBindings.flatMap(({ labels }) => labels),
  },
  {
    id: "flat-deep-architecture",
    typology: "flat-deep-plan-plate",
    stage: "architectural-generation",
    axis: "architectural-generation",
    title: "Flat-Deep Plan Plate · Architectural generation",
    rulesetId: "flat-deep-plan-plate/architectural-generation",
    rulesetVersion: flatDeepPlanPlateRules.version,
    requirements: describeRules(flatDeepPlanPlateRules.architectureBindings),
    checkLabels: flatDeepPlanPlateRules.architectureBindings.flatMap(({ labels }) => labels),
  },
  {
    id: "cascaded-letter",
    typology: "cascaded-terraced-plates",
    stage: "letter-arrangement",
    axis: "letter-arrangement",
    title: "Cascaded Workspace · Letter arrangement",
    rulesetId: "cascaded-terraced-plates/letter-arrangement",
    rulesetVersion: cascadeRules.version,
    requirements: describeRules(cascadeRules.letterBindings),
    checkLabels: cascadeRules.letterBindings.flatMap(({labels}) => labels),
  },
  {
    id: "cascaded-architecture",
    typology: "cascaded-terraced-plates",
    stage: "architectural-generation",
    axis: "architectural-generation",
    title: "Cascaded Workspace · Architectural generation",
    rulesetId: "cascaded-terraced-plates/architectural-generation",
    rulesetVersion: cascadeRules.version,
    requirements: describeRules(cascadeRules.architectureBindings),
    checkLabels: cascadeRules.architectureBindings.flatMap(({labels}) => labels),
  },
  {
    id: "void-edge-letter",
    typology: "void-edge-workspace",
    stage: "letter-arrangement",
    axis: "letter-arrangement",
    title: "Void-Edge Workspace · Letter arrangement",
    rulesetId: "void-edge-workspace/letter-arrangement",
    rulesetVersion: voidEdgeRules.version,
    requirements: describeRules(voidEdgeRules.letterBindings),
    checkLabels: voidEdgeRules.letterBindings.flatMap(({ labels }) => labels),
  },
  {
    id: "void-edge-architecture",
    typology: "void-edge-workspace",
    stage: "architectural-generation",
    axis: "architectural-generation",
    title: "Void-Edge Workspace · Architectural generation",
    rulesetId: "void-edge-workspace/architectural-generation",
    rulesetVersion: voidEdgeRules.version,
    requirements: describeRules(voidEdgeRules.architectureBindings),
    checkLabels: voidEdgeRules.architectureBindings.flatMap(({ labels }) => labels),
  },
  {
    id: "undulating-letter",
    typology: "folded-undulating-work-surface",
    stage: "letter-arrangement",
    axis: "letter-arrangement",
    title: "Undulating Workspace · Letter arrangement",
    rulesetId: "folded-undulating-work-surface/letter-arrangement",
    rulesetVersion: undulatingRules.version,
    requirements: describeRules(undulatingRules.letterBindings),
    checkLabels: undulatingRules.letterBindings.flatMap(({ labels }) => labels),
  },
  {
    id: "undulating-architecture",
    typology: "folded-undulating-work-surface",
    stage: "architectural-generation",
    axis: "architectural-generation",
    title: "Undulating Workspace · Architectural generation",
    rulesetId: "folded-undulating-work-surface/architectural-generation",
    rulesetVersion: undulatingRules.version,
    requirements: describeRules(undulatingRules.architectureBindings),
    checkLabels: undulatingRules.architectureBindings.flatMap(({ labels }) => labels),
  },
];

export function sectionsForTypology(typology: string) {
  return WORKSPACE_RULE_SECTIONS.filter((section) => section.typology === typology);
}

export function sectionForCheck(typology: string, label: string) {
  return WORKSPACE_RULE_SECTIONS.find((section) => section.typology === typology && section.checkLabels.includes(label))
    ?? WORKSPACE_RULE_SECTIONS.find((section) => section.checkLabels.includes(label))
    ?? WORKSPACE_RULE_SECTIONS[0];
}

export type OfficeCheckStatus = "pass" | "fail" | "unverified";

export function summarizeWorkspaceChecks(
  typology: string,
  checks: { label: string; status: OfficeCheckStatus; detail: string }[],
) {
  return sectionsForTypology(typology).map((section) => {
    const items = checks.filter((check) => section.checkLabels.includes(check.label));
    const failed = items.filter((item) => item.status === "fail").length;
    const passed = items.filter((item) => item.status === "pass").length;
    const unverified = items.filter((item) => item.status === "unverified").length;
    const status: OfficeCheckStatus = failed ? "fail" : unverified ? "unverified" : items.length ? "pass" : "unverified";
    return { section, items, passed, failed, unverified, status };
  });
}

export { WORKSPACE_TYPOLOGIES, workspaceTypologyName };
