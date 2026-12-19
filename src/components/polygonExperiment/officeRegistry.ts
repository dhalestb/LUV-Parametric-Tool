import {reportRules as hall} from './workspaceRules/open-hall-workspace.report';
import {reportRules as edge} from './workspaceRules/void-edge-workspace.report';
import type {RegistryItem} from './model';
const entries=[
  {
    "id": "open-hall-workspace",
    "name": "Open Hall Workspace",
    "variants": [
      "native-v1.6.0"
    ],
    "A": {
      "entry": "arrangeOfficeLetters",
      "statements": [
        "Seat L guides for the floor, mezzanine, columns, wall panels and skylights."
      ],
      "parameters": {
        "version": "1.6.0",
        "sourceCommit": "ec79619d4b073ca09e2b6a466fa1f8cf2d2b9c4e"
      },
      "bindings": [
        {
          "category": "A",
          "sourceFile": "src/components/polygonExperiment/workspaceRules/open-hall-workspace.ts",
          "sha256": "3286e8d99de8ab45fb236c77c848b6026e6eacbe1b65815052e33dbb5f0a673c"
        }
      ]
    },
    "B": {
      "entry": "buildOfficeWorkspace",
      "statements": [
        "Assemble the hall, open mezzanine, perimeter walls and skylight roof."
      ],
      "parameters": {
        "version": "1.6.0"
      },
      "bindings": [
        {
          "category": "B",
          "sourceFile": "src/components/polygonExperiment/workspaceRules/open-hall-workspace.geometry.ts",
          "sha256": "8854e0aab15bf2251ad232ea033fbd7c78affa4fe885e625e6263a282a10c252"
        }
      ]
    },
    "evidence": []
  },
  {
    "id": "void-edge-workspace",
    "name": "Void Edge Workspace",
    "variants": [
      "native-v2.21.0"
    ],
    "A": {
      "entry": "voidEdgePlate",
      "statements": [
        "Arrange opposing plate and core U groups, bowed wall guides and paired column Ls."
      ],
      "parameters": {
        "version": "2.21.0",
        "sourceCommit": "ec79619d4b073ca09e2b6a466fa1f8cf2d2b9c4e"
      },
      "bindings": [
        {
          "category": "A",
          "sourceFile": "src/components/polygonExperiment/workspaceRules/void-edge-plate.ts",
          "sha256": "69b5d9948a8d4fcbc2a62214a0988e1b51aacd73e74c00c18e206771d6aa7c45"
        }
      ]
    },
    "B": {
      "entry": "buildOfficeWorkspace",
      "statements": [
        "Assemble rotating plates, alternating hollow cores and free stories with bowed walls and twisted piers."
      ],
      "parameters": {
        "version": "2.21.0"
      },
      "bindings": [
        {
          "category": "B",
          "sourceFile": "src/components/polygonExperiment/workspaceRules/void-edge-workspace.geometry.ts",
          "sha256": "3991aae69415fecba6d33f9ea0dcd18dce365426b3358426119603d212ee02b8"
        }
      ]
    },
    "evidence": []
  }
] satisfies RegistryItem[];
const existingRules=entries.map(r=>{const rules=r.id==='open-hall-workspace'?hall:edge;return {...r,A:{...r.A,statements:rules.letterBindings.map(b=>b.title)},B:{...r.B,statements:rules.architectureBindings.map(b=>b.title)}};});

import {reportRules as cascade} from '../../../vendor/proto-form/src/components/workspace-rules/cascaded-terraced-plates.report';
import {reportRules as wave} from '../../../vendor/proto-form/src/components/workspace-rules/folded-undulating-work-surface.report';
import type {TierId} from './model';
export const tierSource='341c9db7a765cffd01e7b3aedf43384a26eaada2';
const tierRules=([
 ['cascaded-terraced-plates','Cascaded Terraced Plates',cascade],
 ['folded-undulating-work-surface','Folded Undulating Work Surface',wave],
] as const).map(([id,name,report])=>({
 id,name,variants:['native-v'+report.version],evidence:[],
 A:{entry:'arrangeOfficeLetters',parameters:{version:report.version,sourceCommit:tierSource},
   statements:report.letterBindings.map(rule=>rule.title),bindings:[
    {category:'A',sourceFile:'src/components/officeWorkspaceRules.ts',sha256:'ffce40278972a4fba14a44e7d2785f39daf961d971a39149d41d3f1f0b8490b4'},
    {category:'A',sourceFile:'src/components/workspace-rules/folded-undulating-starter.ts',sha256:'b5c8fb27f94fbcb9d6ff563a5722480194b46c0ab1b414aa2112a7653e40545f'},
    ...(id==='cascaded-terraced-plates'?[{category:'A',sourceFile:'src/components/workspace-rules/cascaded-angles.ts',sha256:'51938d522bcf4ff8fc474e993acb97be0943faf41be434965f90e3a2cd9c50a0'}] as const:[])]},
 B:{entry:'buildOfficeWorkspace',parameters:{version:report.version},
   statements:report.architectureBindings.map(rule=>rule.title),bindings:[
    {category:'B',sourceFile:'src/components/officeWorkspaceGeometry.ts',sha256:'f7b2d3eeed9aa9769e70e399355dcd95c681f7c161b885db3ef2257d02a330f1'},
    {category:'B',sourceFile:'src/components/workspace-rules/folded-undulating-work-surface.geometry.ts',sha256:'ae62c0c573867738fed8b30872f8b0a29f4558244dfd32a07c7d5654de373488'}]}
} satisfies RegistryItem & {id:TierId}));
export const officeRules=[...existingRules,...tierRules];
