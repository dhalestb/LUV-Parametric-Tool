import {get, list, put} from '@vercel/blob';
import {randomUUID} from 'node:crypto';
import {access, link, mkdir, readFile, readdir, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import type {AmphitheaterSummary} from '@/components/amphitheaterInteractiveTypes';

const localRoot = path.join(process.cwd(), 'data/lobby-generated/v1');
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const validLobbyStudyId = (id: string) => idPattern.test(id);
export type LobbyCollection = {kind: 'shared'} | {kind: 'visitor'; owner: string};
const blobPrefix = (collection: LobbyCollection) => {
  const base = `lobby-generated/v1/${process.env.VERCEL_ENV || 'development'}/`;
  return collection.kind === 'shared' ? base + 'shared/' : base + 'visitors/' + collection.owner + '/';
};
const isMissing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';

export class LobbyStorageError extends Error {}

export function hasLobbyBlobStorage() {
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) return true;
  if (process.env.VERCEL) throw new LobbyStorageError('Private Lobby study storage is not connected to this deployment.');
  return false;
}

async function storageOperation<T>(operation: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (cause) {
    if (cause instanceof LobbyStorageError) throw cause;
    throw new LobbyStorageError(`Could not ${operation} in Lobby study storage.`, {cause});
  }
}

function localFolder(collection: LobbyCollection) {
  return collection.kind === 'shared' ? localRoot : path.join(process.cwd(), '.workspace-studies', blobPrefix(collection));
}

function recordPath(id: string, collection: LobbyCollection = {kind: 'shared'}) {
  if (!validLobbyStudyId(id)) throw new Error('Invalid Lobby study identity.');
  return path.join(localFolder(collection), id + '.json');
}

async function readLocal(id: string, collection: LobbyCollection = {kind: 'shared'}) {
  try {
    return await readFile(recordPath(id, collection), 'utf8');
  } catch (e) {
    if (isMissing(e)) return null;
    throw e;
  }
}

async function readBlob(pathname: string) {
  const blob = await get(pathname, {access: 'private', useCache: false});
  if (!blob) return null;
  if (blob.statusCode !== 200) throw new Error('Unexpected private Blob response.');
  return new Response(blob.stream).text();
}

export function readLobbyStudy(collection: LobbyCollection, id: string) {
  return storageOperation('read the record', async () => {
    if (!validLobbyStudyId(id)) throw new Error('Invalid study identity.');
    if (collection.kind === 'shared') {
      const historical = await readLocal(id);
      if (historical !== null) return historical;
    }
    if (!hasLobbyBlobStorage()) return collection.kind === 'visitor' ? readLocal(id, collection) : null;
    return readBlob(blobPrefix(collection) + id + '.json');
  });
}

export function parseLobbyStudy(id: string, raw: string) {
  try {
    const record = JSON.parse(raw);
    if (record.id !== id || !record.request || typeof record.created !== 'string') throw new Error('Invalid study identity or metadata.');
    return record;
  } catch (cause) {
    throw new LobbyStorageError('The stored Lobby study is unreadable.', {cause});
  }
}

export function saveLobbyStudy(collection: LobbyCollection, id: string, raw: string) {
  return storageOperation('save the validated record', async () => {
    const file = recordPath(id, collection);
    if (hasLobbyBlobStorage()) {
      // A bundled historical ID must never be shadowed by a new Blob.
      try {
        await access(file);
        throw new Error('Study identity already exists.');
      } catch (e) {
        if (!isMissing(e)) throw e;
      }
      await put(blobPrefix(collection) + id + '.json', raw, {
        access: 'private', addRandomSuffix: false, allowOverwrite: false, contentType: 'application/json',
      });
      return;
    }
    await mkdir(localFolder(collection), {recursive: true});
    const pending = path.join(localFolder(collection), randomUUID() + '.pending');
    try {
      await writeFile(pending, raw, {flag: 'wx'});
      // Publish complete bytes atomically. link fails if the identity already exists.
      await link(pending, file);
    } finally {
      await unlink(pending).catch(() => {});
    }
  });
}

export function listLobbyStudies(collection: LobbyCollection) {
  return storageOperation('list the records', async () => {
    const durable = hasLobbyBlobStorage();
    const studies = new Map<string, AmphitheaterSummary>();
    function add(id: string, raw: string | null) {
      if (raw === null) throw new Error('Listed study is missing.');
      const {created, request, sourceCount, volume} = parseLobbyStudy(id, raw);
      studies.set(id, {id, created, request, sourceCount, volume});
    }
    let files: string[] = [];
    try {
      if (collection.kind === 'shared' || !durable) files = await readdir(localFolder(collection));
    } catch (e) {
      if (!isMissing(e)) throw e;
    }
    for (const file of files) {
      const id = file.slice(0, -5);
      if (file.endsWith('.json') && validLobbyStudyId(id)) add(id, await readLocal(id, collection));
    }
    if (durable) {
      const prefix = blobPrefix(collection);
      let cursor: string | undefined;
      do {
        const page = await list({prefix, cursor, limit: 1000});
        const ids = page.blobs.map(b => b.pathname.slice(prefix.length))
          .filter(name => name.endsWith('.json')).map(name => name.slice(0, -5))
          .filter(id => validLobbyStudyId(id) && !studies.has(id));
        for (let i = 0; i < ids.length; i += 4) {
          await Promise.all(ids.slice(i, i + 4).map(async id => add(id, await readBlob(prefix + id + '.json'))));
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
    }
    return [...studies.values()].sort((a, b) => b.created.localeCompare(a.created) || a.id.localeCompare(b.id));
  });
}
