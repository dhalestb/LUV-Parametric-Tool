import type {AmphitheaterRequest} from '../amphitheaterInteractiveTypes';
import {rememberVoidEdgeGuides} from './void-edge-plate';
import {voidEdgeCoreGuideSizes} from './void-edge-workspace.rules';

/** Keep the layout information with its source when the editor turns it into a custom draft. */
export function openWorkspaceGuideOrigin(request:AmphitheaterRequest,studyId?:string){
  if(request.workspaceTypology==='folded-undulating-work-surface'){
    return {typology:request.workspaceTypology,seed:request.undulatingCutSeed} as const;
  }
  if(request.workspaceTypology==='void-edge-workspace'){
    return {typology:request.workspaceTypology,height:request.field.height,studyId,
      guides:rememberVoidEdgeGuides(request.source,request.field.height),
      coreSizes:voidEdgeCoreGuideSizes(request.voidEdgeCore,request.source)} as const;
  }
}

export function savedUndulatingCutSeed(typology:AmphitheaterRequest['workspaceTypology']|'',origin:ReturnType<typeof openWorkspaceGuideOrigin>){
  if(typology==='folded-undulating-work-surface'&&origin?.typology===typology)return origin.seed;
}

/** Older JSON has no stored reference. Pair its U slots within the same plate and role. */
export function bindVoidEdgeDraft(draft:AmphitheaterRequest['source'],saved:AmphitheaterRequest['source']){
  if(!draft.some(p=>p.letter==='U'&&(!p.voidEdgeRole||p.voidEdgeRole==='core')&&!p.voidEdgeGuideReference))return draft;
  const slots=(source:typeof draft)=>{
    const groups=new Map<string,typeof draft>();
    for(const p of source){
      if(p.letter!=='U'||(p.voidEdgeRole&&p.voidEdgeRole!=='core'))continue;
      const key=[p.voidEdgeRole??'main',p.voidEdgePlateDatum??'legacy'].join('/');
      const group=groups.get(key)??[];
      group.push(p);
      groups.set(key,group);
    }
    return groups;
  };
  const originals=slots(saved),bound=new Map<typeof draft[number],typeof draft[number]>();
  for(const [key,group] of slots(draft)){
    const original=originals.get(key);
    if(original?.length!==group.length)continue;
    group.forEach((p,i)=>{
      if(!p.voidEdgeGuideReference)bound.set(p,{...p,voidEdgeGuideReference:original[i].voidEdgeGuideReference});
    });
  }
  return draft.map(p=>bound.get(p)??p);
}

type Guide = AmphitheaterRequest['source'][number];

export function voidEdgeReadOnlyReason(guide: Guide) {
  if (guide.voidEdgeRole === 'column') return 'Read-only column L. Its position follows the core U endpoints. Use Column L size to resize it.';
  if (guide.voidEdgeRole === 'wall') return 'Read-only wall U. Its position follows the paired plate U bends. Use the vertical wall U settings to resize it.';
}

/** A JSON draft may contain either the saved guides or the preview refitted to new controls. */
export function voidEdgeDerivedEditError(draft: Guide[], reference: Guide[]) {
  const originals = reference.filter(voidEdgeReadOnlyReason);
  const remaining = new Set(originals);
  for (const [index, guide] of draft.entries()) {
    const reason = voidEdgeReadOnlyReason(guide);
    if (!reason) continue;
    const match = originals.find(p => remaining.has(p) && p.voidEdgeRole === guide.voidEdgeRole
      && p.letter === guide.letter && p.voidEdgePlateDatum === guide.voidEdgePlateDatum
      && p.voidEdgeWallId === guide.voidEdgeWallId && (p.rotationOrder ?? 'XYZ') === (guide.rotationOrder ?? 'XYZ')
      && (['x','y','z','rx','ry','rz','scale','scaleX','scaleY','scaleZ'] as const).every(k => Math.abs(p[k]-guide[k]) <= 1e-6));
    if (!match) return 'Void-Edge guide ' + (index+1) + '. ' + reason;
    remaining.delete(match);
  }
  if (remaining.size) return 'Restore the missing read-only Void-Edge column L or wall U before applying this draft.';
}
