import {createHash} from 'node:crypto';
import {workspaceRulesetIds} from '../components/workspaceDualRulesets';
import type {AmphitheaterRequest} from '../components/amphitheaterInteractiveTypes';
import type {WorkspaceAccess} from './workspaceStudyAccess';
import {parseWorkspaceRecord, validWorkspaceId, workspaceStorageOperation, workspaceStudyResponse} from './workspaceStudyStorage';

export type WorkspaceRequest = AmphitheaterRequest & {
  workspaceOperation?: 'new' | 'regenerate';
  workspaceParentStudyId?: string;
  workspaceParentStudySHA256?: string;
};
export class WorkspaceRequestError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function verifyWorkspaceParent(access: WorkspaceAccess, incoming: WorkspaceRequest): Promise<WorkspaceRequest> {
  const request = {...incoming};
  delete request.workspaceParentStudySHA256;
  if (request.workspaceOperation !== undefined && !['new', 'regenerate'].includes(request.workspaceOperation))
    throw new WorkspaceRequestError('Unknown Workspace operation.');
  if (request.workspaceOperation !== 'regenerate') {
    if (request.workspaceParentStudyId !== undefined) throw new WorkspaceRequestError('A saved parent requires regeneration.');
    return request;
  }
  const id = request.workspaceParentStudyId;
  if (typeof id !== 'string' || !validWorkspaceId(id)) throw new WorkspaceRequestError('Regeneration requires the saved parent identity.');
  const response = await workspaceStudyResponse(access, id);
  if (response.status === 404) throw new WorkspaceRequestError('Saved Workspace parent not found.', 404);
  if (!response.ok) throw new WorkspaceRequestError('Saved Workspace parent is unavailable.', 503);
  const raw = await workspaceStorageOperation(() => response.text());
  const parent = parseWorkspaceRecord(raw, id);
  const saved = parent.request;
  if (!saved.workspaceTypology || request.workspaceTypology !== saved.workspaceTypology)
    throw new WorkspaceRequestError('Regeneration must retain the saved Workspace typology.');
  const rules = workspaceRulesetIds(saved.workspaceTypology);
  const tier = saved.workspaceTypology === 'cascaded-terraced-plates' || saved.workspaceTypology === 'folded-undulating-work-surface';
  const version = tier && saved.rulesetVersion === '1.2.0/1.2.0' ? '1.2.0' : rules.version;
  const expected = {
    letterArrangementRulesetId: rules.letter,
    architecturalGenerationRulesetId: rules.architecture,
    letterArrangementRulesetVersion: version,
    architecturalGenerationRulesetVersion: version,
    rulesetId: rules.letter + '+' + rules.architecture,
    rulesetVersion: version + '/' + version,
  };
  for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
    if (saved[key] !== expected[key]) throw new WorkspaceRequestError(
      'The saved Workspace ruleset is unavailable for regeneration. The historical study can still be opened.', 409);
    if (request[key] !== undefined && request[key] !== saved[key])
      throw new WorkspaceRequestError('Regeneration must retain the saved Workspace ruleset.', 409);
  }
  return {...request, ...expected, workspaceParentStudySHA256: createHash('sha256').update(raw).digest('hex')};
}
