import type {RegistryItem} from './model';
import {workspaceRulesetIds,workspaceTypologyName,WORKSPACE_DEFAULT_FIELDS,type WorkspaceTypology} from '../workspaceDualRulesets';
import {reportRules as hall} from '../workspace-rules/open-hall-workspace.report';
import {reportRules as edge} from '../workspace-rules/void-edge-workspace.report';
import {reportRules as cascade} from '../workspace-rules/cascaded-terraced-plates.report';
import {reportRules as undulating} from '../workspace-rules/folded-undulating-work-surface.report';
import {reportRules as flat} from '../workspace-rules/flat-deep-plan-plate.report';

export const workspaceSourceCommit='1880131526b4365a68962c3fb8d49f2ccafd858c';
const reports={
 'open-hall-workspace':hall,
 'void-edge-workspace':edge,
 'cascaded-terraced-plates':cascade,
 'folded-undulating-work-surface':undulating,
 'flat-deep-plan-plate':flat,
};

// Fingerprints identify the shared engines. The catalog text and versions come from their live reports.
const hashes={
  "workspace-rules/open-hall-workspace": "7e5b04cdf63585b6c4c87a66fce060dbc71ab78a44a968d27d787cbfd18648ff",
  "workspace-rules/open-hall-workspace.geometry": "2c2c618e24ae211552ef7f7ba752169e5a694ca1c7861915e37535f448350bbc",
  "workspace-rules/void-edge-plate": "76922474bf4d660c178d8f33f1ef36c1fc0024b40e1df5947e87cb52c7c95131",
  "workspace-rules/void-edge-workspace.rules": "7d3d09091509cd1a46998537b4c3e5bd00c75523993d1791665f633235860714",
  "workspace-rules/void-edge-workspace.geometry": "f5b858f43edd723b51ef5666cd1656dcd88ab4df5a45a7de6e88e947efa1364d",
  "officeWorkspaceRules": "ffce40278972a4fba14a44e7d2785f39daf961d971a39149d41d3f1f0b8490b4",
  "workspace-rules/cascaded-angles": "51938d522bcf4ff8fc474e993acb97be0943faf41be434965f90e3a2cd9c50a0",
  "workspace-rules/cascaded-terraced-plates.rules": "cdb17601fe3144368e7ccb1497395dc7cefc271de11f73b9ecfc4a21ff2ad43f",
  "workspace-rules/folded-undulating-work-surface.geometry": "ae62c0c573867738fed8b30872f8b0a29f4558244dfd32a07c7d5654de373488",
  "workspace-rules/cascaded-wall.rules": "6bd89783aa2de7f89c6fc79c09058619af070ee080e97ab3d339840d11986cfb",
  "workspace-rules/folded-undulating-starter": "b5c8fb27f94fbcb9d6ff563a5722480194b46c0ab1b414aa2112a7653e40545f",
  "workspace-rules/folded-undulating-guide-rules": "1e3408c8a7c8ac57e64a44e9e2b366ae6d93aba9d820049122ab7a11f989a33b",
  "workspace-rules/folded-undulating-work-surface.rules": "ac673354d2401bc578977e657cd9a085ca58c1aea52368100895c06404db03a3",
  "workspace-rules/flat-deep-plan-plate": "3b3c7e413dd31e0ba988f234e41b63f27e72e95a15d66254d1f0f775b17669b8",
  "workspace-rules/flat-deep-plan-plate.plan": "556719def0c735a3ccd9466249720990be84b081b8444255f039a5b79aeeab60",
  "workspace-rules/flat-deep-plan-plate.geometry": "1750f7ad58851e46cfdb1a73e568156ebb6d4e227799ce39bd096812205985e5"
};
type Module=keyof typeof hashes;
function bindings(category:'A'|'B',sources:Module[]){
 return sources.map(file=>({category,sourceFile:'src/components/'+file+'.ts',sha256:hashes[file]}));
}
export function workspaceEntry<T extends WorkspaceTypology>(id:T,letters:Module[],geometry:Module[]){
 const rules=reports[id],{version,letter,architecture}=workspaceRulesetIds(id);
 const {width,depth,height}=WORKSPACE_DEFAULT_FIELDS[id];
 const parameters={sourceCommit:workspaceSourceCommit,version,fieldFeet:[width,depth,height]};
 return {
  id,name:workspaceTypologyName(id),variants:['native-v'+version],
  A:{entry:'arrangeOfficeLetters',statements:rules.letterBindings.map(b=>b.title),
    parameters:{...parameters,ruleset:letter},bindings:bindings('A',letters)},
  B:{entry:'buildOfficeWorkspace',statements:rules.architectureBindings.map(b=>b.title),
    parameters:{...parameters,ruleset:architecture},bindings:bindings('B',geometry)},
  evidence:[] as RegistryItem['evidence'],
 } satisfies RegistryItem & {id:T};
}
export const officeRules=[
 workspaceEntry('open-hall-workspace',['workspace-rules/open-hall-workspace'],['workspace-rules/open-hall-workspace.geometry']),
 workspaceEntry('void-edge-workspace',['workspace-rules/void-edge-plate','workspace-rules/void-edge-workspace.rules'],['workspace-rules/void-edge-workspace.geometry']),
 workspaceEntry('cascaded-terraced-plates',['officeWorkspaceRules','workspace-rules/cascaded-angles','workspace-rules/cascaded-terraced-plates.rules'],['workspace-rules/folded-undulating-work-surface.geometry','workspace-rules/cascaded-wall.rules']),
 workspaceEntry('folded-undulating-work-surface',['workspace-rules/folded-undulating-starter','workspace-rules/folded-undulating-guide-rules'],['workspace-rules/folded-undulating-work-surface.geometry','workspace-rules/folded-undulating-work-surface.rules']),
];
