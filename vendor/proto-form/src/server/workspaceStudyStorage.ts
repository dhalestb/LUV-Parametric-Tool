import {get, list, put} from '@vercel/blob';
import {readFile, readdir, mkdir, writeFile, link, unlink} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {requireStudyStorage, studyResponse} from './amphitheaterStorage';
import {workspacePrivateHeaders, type WorkspaceAccess} from './workspaceStudyAccess';
import type {AmphitheaterResult, AmphitheaterSummary} from '../components/amphitheaterInteractiveTypes';

import type {AmphitheaterResult as GatheringResult} from '../../vendor/gathering-preserved/src/components/amphitheaterInteractiveTypes';

const localRoot = path.join(process.cwd(), '.workspace-studies');
const legacyRoot = path.join(process.cwd(), '.amphitheater-runs');
export const validWorkspaceId = (id: string) => /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
const durable = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const missing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';
export class WorkspaceStorageError extends Error {}

export async function workspaceStorageOperation<T>(work: () => Promise<T>): Promise<T> {
  try {
    requireStudyStorage();
    return await work();
  } catch (cause) {
    if (cause instanceof WorkspaceStorageError) throw cause;
    throw new WorkspaceStorageError('Workspace study storage is unavailable. Retry loading your saved studies.', {cause});
  }
}

function prefix(access: WorkspaceAccess) {
  if (!access.owner || !/^[a-f0-9]{64}$/.test(access.owner)) throw Error('Workspace owner is required.');
  return `${access.category ?? 'workspace'}/v1/${process.env.VERCEL_ENV || 'development'}/visitors/${access.owner}/`;
}

function recordPath(access: WorkspaceAccess, id: string) {
  if (!validWorkspaceId(id)) throw Error('Invalid study identity.');
  return prefix(access) + id + '/result.json';
}

export function parseWorkspaceRecord(raw: string, id: string, category: 'workspace' | 'gathering' = 'workspace'): AmphitheaterResult {
  try {
    const r = JSON.parse(raw) as AmphitheaterResult;
    if (r.id !== id || (category === 'workspace' ? r.request?.generator !== 'workspace-ten-rule' : !['typology-baseline', 'source-preserving'].includes(r.request?.generator)) || !r.validation?.passed ||
        !Array.isArray(r.request.source) || !r.architecture || typeof r.created !== 'string') throw Error('Invalid Workspace record.');
    return r;
  } catch (cause) {
    throw new WorkspaceStorageError('The saved Workspace record is unreadable.', {cause});
  }
}

async function localResponse(file: string) {
  try { return new Response(await readFile(file), {headers: workspacePrivateHeaders}); }
  catch (e) { if (missing(e)) return null; throw e; }
}

export function workspaceStudyResponse(access: WorkspaceAccess, id: string): Promise<Response> {
  return workspaceStorageOperation(async () => {
    if (!validWorkspaceId(id)) throw Error('Invalid study identity.');
    if (access.owner) {
      const file = recordPath(access, id);
      if (durable()) {
        const blob = await get(file, {access: 'private', useCache: false});
        if (blob) {
          if (blob.statusCode !== 200) throw Error('Unexpected Blob status.');
          return new Response(blob.stream, {headers: {...workspacePrivateHeaders, 'Content-Type': 'application/json'}});
        }
      } else {
        const response = await localResponse(path.join(localRoot, file));
        if (response) { response.headers.set('Content-Type', 'application/json'); return response; }
      }
    }
    if (access.legacy && !access.category) {
      // Legacy records keep their original identity, bytes, owner status and storage location.
      const response = await localResponse(path.join(legacyRoot, id, 'result.json')) ?? await studyResponse(id);
      if (response.ok) {
        const raw = await response.text();
        const candidate = JSON.parse(raw);
        if (candidate.request?.generator === 'workspace-ten-rule') {
          parseWorkspaceRecord(raw, id);
          return new Response(raw, {headers: {...workspacePrivateHeaders, 'Content-Type': 'application/json'}});
        }
      } else if (response.status !== 404) throw Error('Legacy study read failed.');
    }
    return Response.json({error: 'Study not found'}, {status: 404, headers: workspacePrivateHeaders});
  });
}

export function saveWorkspaceStudy(access: WorkspaceAccess, result: AmphitheaterResult | GatheringResult) {
  return workspaceStorageOperation(async () => {
    const file = recordPath(access, result.id), raw = JSON.stringify(result);
    parseWorkspaceRecord(raw, result.id, access.category);
    if (durable()) {
      // One immutable object is the publication point for both listing and retrieval.
      await put(file, raw, {access: 'private', addRandomSuffix: false, allowOverwrite: false, contentType: 'application/json'});
      return;
    }
    const destination = path.join(localRoot, file);
    await mkdir(path.dirname(destination), {recursive: true});
    const pending = path.join(path.dirname(destination), randomUUID() + '.pending');
    try {
      await writeFile(pending, raw, {flag: 'wx'});
      await link(pending, destination);
    } finally { await unlink(pending).catch(() => {}); }
  });
}

async function localIds(folder: string) {
  try { return (await readdir(folder)).filter(validWorkspaceId); }
  catch (e) { if (missing(e)) return []; throw e; }
}

async function blobIds(folder: string) {
  const ids: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({prefix: folder, cursor, limit: 1000});
    for (const blob of page.blobs) {
      const name = blob.pathname.slice(folder.length);
      const id = name.split('/')[0];
      if (validWorkspaceId(id) && name === id + '/result.json') ids.push(id);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return ids;
}

export function workspaceStudySummaries(access: WorkspaceAccess) {
  return workspaceStorageOperation(async () => {
    const ids = new Set<string>();
    if (access.owner) {
      const folder = prefix(access);
      for (const id of durable() ? await blobIds(folder) : await localIds(path.join(localRoot, folder))) ids.add(id);
    }
    if (access.legacy && !access.category) {
      for (const id of await localIds(legacyRoot)) ids.add(id);
      if (durable()) for (const id of await blobIds('amphitheater/v1/')) ids.add(id);
    }
    const studies: AmphitheaterSummary[] = [];
    const ordered = [...ids];
    for (let i = 0; i < ordered.length; i += 4) {
      await Promise.all(ordered.slice(i, i + 4).map(async id => {
        const response = await workspaceStudyResponse(access, id);
        if (response.status === 404) return; // Legacy folders may contain workers or Gathering studies.
        if (!response.ok) throw Error('Listed study is unavailable.');
        const record = parseWorkspaceRecord(await response.text(), id, access.category);
        const {created, request, sourceCount, volume} = record;
        studies.push({id, created, request, sourceCount, volume});
      }));
    }
    return studies.sort((a, b) => b.created.localeCompare(a.created) || a.id.localeCompare(b.id));
  });
}
