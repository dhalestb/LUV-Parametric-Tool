import type { PrototypeTypologyId } from "./amphitheaterPrototype";
import type { Fit, HybridRuleset } from './hybrid/analyzeHybrid';
import { imageToWebp } from './boardRaster';

export type PresentationGraphic = { typology: PrototypeTypologyId; name: string; image: Blob };
export type HybridProof = { slot: string; name: string; image: Blob; fits?: Fit[] | null; ruleset?: HybridRuleset; uploaded?: boolean };
export type PresentationBoard = 'blank' | 'geometry' | 'rules' | 'lobby-proofs' | 'lobby-isos';
const storeName = (board: PresentationBoard) => board === 'geometry' ? 'geometry' : board === 'lobby-proofs' ? 'lobbyProofs' : board === 'lobby-isos' ? 'lobbyProofIsos' : 'graphics';
export type BoardCollection = 'composition-presentation' | '18x18';
const databases = new Map<BoardCollection, Promise<IDBDatabase>>();
function openStore(collection: BoardCollection = 'composition-presentation'): Promise<IDBDatabase> {
  const pending = databases.get(collection);
  if (pending) return pending;
  const database = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(collection, collection === '18x18' ? 1 : 7);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      if (collection === '18x18') {
        db.createObjectStore('pdfBoard');
        return;
      }
      if (event.oldVersion < 1) db.createObjectStore("graphics", { keyPath: "typology" });
      else if (event.oldVersion < 2) {
        const transaction = request.transaction!;
        const records = transaction.objectStore("graphics").getAll();
        records.onsuccess = () => {
          db.deleteObjectStore("graphics");
          const next = db.createObjectStore("graphics", { keyPath: "typology" });
          for (const record of records.result as Array<{ typology: PrototypeTypologyId; image: Blob }>) next.put({ typology: record.typology, name: record.typology, image: record.image });
        };
      }
      if (event.oldVersion < 3) db.createObjectStore("geometry", { keyPath: "typology" });
      if (event.oldVersion < 4) db.createObjectStore("pdfBoard");
      if (event.oldVersion < 5 && !db.objectStoreNames.contains("lobbyProofs")) db.createObjectStore("lobbyProofs", { keyPath: "typology" });
      if (event.oldVersion < 6 && !db.objectStoreNames.contains("lobbyProofIsos")) db.createObjectStore("lobbyProofIsos", { keyPath: "typology" });
      if (event.oldVersion < 7) db.createObjectStore("hybridProofs", { keyPath: "slot" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databases.delete(collection); };
      db.onclose = () => databases.delete(collection);
      resolve(db);
    };
    request.onerror = () => { databases.delete(collection); reject(request.error ?? new Error("Could not open presentation storage.")); };
  });
  databases.set(collection, database);
  return database;
}
export async function savePresentationGraphic(typology: PrototypeTypologyId, name: string, image: Blob, board: PresentationBoard = 'rules') {
  if ((board === 'lobby-proofs' || board === 'lobby-isos') && image.type.startsWith('image/')) {
    image = await imageToWebp(image, true);
  }
  await saveGraphicRecord(storeName(board), { typology, name, image });
}
export function saveHybridProof(proof: HybridProof) {
  return saveGraphicRecord('hybridProofs', proof);
}
export function notifyPresentationUpdated() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel("composition-presentation");
  channel.postMessage("updated");
  channel.close();
}
async function saveGraphicRecord(store: string, record: PresentationGraphic | HybridProof) {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(store, "readwrite", { durability: 'strict' });
      transaction.objectStore(store).put(record);
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("Could not save graphic."));
    });
    notifyPresentationUpdated();
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function loadPresentationGraphics(board: PresentationBoard = 'rules'): Promise<PresentationGraphic[]> {
  return loadGraphicRecords<PresentationGraphic>(storeName(board));
}
export function loadHybridProofs() {
  return loadGraphicRecords<HybridProof>('hybridProofs');
}
async function loadGraphicRecords<T>(store: string): Promise<T[]> {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(store, "readonly").objectStore(store).getAll();
      request.onsuccess = () => resolve(request.result as T[]);
      request.onerror = () => reject(request.error ?? new Error("Could not load graphics."));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function savePresentationPdf(file: Blob, id = 'current', collection?: BoardCollection) {
  const db = await openStore(collection);
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('pdfBoard', 'readwrite', { durability: 'strict' });
      transaction.objectStore('pdfBoard').put(file, id);
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error('Could not save the PDF to the blank board.'));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function loadPresentationPdf(id = 'current'): Promise<Blob | null> {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('pdfBoard', 'readonly').objectStore('pdfBoard').get(id);
      request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null);
      request.onerror = () => reject(request.error ?? new Error('Could not load the PDF board.'));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
/** Read several boards in one transaction so neighboring slides can be prepared together. */
export async function loadPresentationPdfs(ids: string[], collection?: BoardCollection): Promise<Map<string, Blob>> {
  const unique = [...new Set(ids)];
  const db = await openStore(collection);
  return new Promise((resolve, reject) => {
    if (!unique.length) { resolve(new Map()); return; }
    const tx = db.transaction('pdfBoard', 'readonly');
    const store = tx.objectStore('pdfBoard');
    const result = new Map<string, Blob>();
    let pending = unique.length;
    for (const id of unique) {
      const request = store.get(id);
      request.onsuccess = () => {
        const file = request.result;
        if (file instanceof Blob) result.set(id, file);
        if (--pending === 0) resolve(result);
      };
      request.onerror = () => reject(request.error ?? new Error('Could not load the PDF board.'));
    }
    tx.onabort = () => reject(tx.error ?? new Error('Could not load the PDF board.'));
  });
}
export type PdfBoard = { id: string; title: string };
export const workspaceProofSlots = Array.from({ length: 5 }, (_, index) => `workspace-proofs-slot-${index + 1}`);
export const BUILT_IN_BOARD_IDS = ['geometry', 'rules', 'lobby-proofs', 'workspace-proofs', 'hybrid-graphic-rules', 'video', 'site-demo', 'prospera-office-vision'] as const;
export const TEMP_GROUP = 6;
const GROUP_COLOR_PALETTE = [
  "#b9bec6", "#9bd5e4", "#71beda", "#43a9cf",
  "#1293c2", "#0e6f92", "#095775", "#073c52",
];
export const DEFAULT_GROUP_COLORS = GROUP_COLOR_PALETTE.slice(0, TEMP_GROUP);
/** Keep a saved sequence, then append any PDF or built-in tab that is missing. */
export function resolveTabOrder(saved: string[] | null | undefined, pdfIds: string[]) {
  const allowed = new Set<string>([...pdfIds, ...BUILT_IN_BOARD_IDS]);
  const next: string[] = [];
  for (const id of saved ?? []) if (allowed.has(id) && !next.includes(id)) next.push(id);
  for (const id of [...pdfIds, ...BUILT_IN_BOARD_IDS]) if (!next.includes(id)) next.push(id);
  return next;
}
type TabLayout = { tabOrder?: string[]; tabGroups?: string[][]; hiddenPublished?: string[] };

function validGroups(value: unknown): value is string[][] {
  return Array.isArray(value) && value.length >= 3 && value.length <= TEMP_GROUP + 1
    && value.every(group => Array.isArray(group) && group.every(id => typeof id === 'string'));
}

export function resolveTabGroups(layout: TabLayout, boards: PdfBoard[], published?: TabLayout | null, collection?: BoardCollection) {
  const { tabOrder, tabGroups } = layout;
  const ids = boards.map(item => item.id);
  if (collection === '18x18') {
    // Keep the visible order of older grouped collections, including Temp.
    const remaining = new Set(ids);
    const saved = tabGroups?.flat() ?? tabOrder ?? [];
    const ordered = saved.filter(id => remaining.delete(id));
    return [[...ordered, ...remaining]];
  }
  const remaining = new Set(resolveTabOrder(tabOrder, ids));
  // Missing built-ins are normally added on load, except for explicit deletions.
  for (const id of layout.hiddenPublished ?? []) remaining.delete(id);
  const defaults = published?.tabGroups;
  let source = validGroups(tabGroups) ? tabGroups : undefined;

  // The previous layout ended Group 2 at Site Demo, swallowing the published
  // third group. Once Temp is saved, all groups are explicitly user-owned.
  if (validGroups(defaults) && (!source || (source.length === 3 && source[1].includes('site-demo') && source[1].includes('rules')))) {
    source = defaults;
  }
  if (!source) {
    // Older flat backups only assigned tabs that were present in the saved order.
    const saved = tabOrder ?? [];
    const rules = boards.find(item => /^rules\s*2d$/i.test(item.title.trim()));
    const start = saved.findIndex(id => id === rules?.id || id === 'rules');
    const end = saved.indexOf('rules') + 1;
    source = start >= 0 && end > start
      ? [saved.slice(0, start), saved.slice(start, end), saved.slice(end)]
      : [[], [], []];
  }
  const groups = source.map(group => group.filter(id => remaining.delete(id)));
  // The original three-group layout had no Temp. Later layouts always put it last.
  const temp = groups.length > 3 ? groups.pop()! : [];
  while (groups.length < TEMP_GROUP) groups.push([]);
  groups.push(temp);
  // Insert the new site study beside Site Rules in existing decks without moving saved tabs.
  const stepped = 'pdf-stepped-amphitheater-site';
  const chapter = defaults?.[2];
  const slot = chapter?.indexOf(stepped) ?? -1;
  if (chapter && slot >= 0 && remaining.delete(stepped)) {
    const previous = groups[2].indexOf(chapter[slot - 1]);
    const demo = groups[2].indexOf('site-demo');
    groups[2].splice(previous >= 0 ? previous + 1 : demo >= 0 ? demo : groups[2].length, 0, stepped);
  }
  // Add only newly published companions. Preserve prior moves and deletions.
  const companions = chapter?.filter(id => id.startsWith('pdf-miami-site-') && remaining.delete(id)) ?? [];
  if (companions.length) {
    const anchor = groups[2].indexOf(stepped);
    const demo = groups[2].indexOf('site-demo');
    groups[2].splice(anchor >= 0 ? anchor + 1 : demo >= 0 ? demo : groups[2].length, 0, ...companions);
  }
  // New published boards in Groups 4 and up belong in their assigned groups.
  // Local placements, including Temp, have already been removed from remaining.
  if (validGroups(defaults) && defaults.length >= 5) {
    for (let i = 3; i < defaults.length - 1; i++) {
      groups[i].push(...defaults[i].filter(id => remaining.delete(id)));
    }
  }
  groups[TEMP_GROUP].push(...remaining);
  return groups;
}
function boardRecord(board: PdfBoard): PdfBoard {
  return { id: board.id, title: board.title };
}
type EncodedBlob = { type: string; data: string };
export type PresentationBackup = TabLayout & {
  version: 1;
  boards: PdfBoard[];
  pdfs: { id: string; file: EncodedBlob }[];
  geometry: { typology: PrototypeTypologyId; name: string; image: EncodedBlob }[];
  rules: { typology: PrototypeTypologyId; name: string; image: EncodedBlob }[];
  hybridProofs?: (Omit<HybridProof, 'image'> & { image: EncodedBlob })[];
};

async function encodeBlob(blob: Blob): Promise<EncodedBlob> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return { type: blob.type, data };
}

function decodeBlob(value: EncodedBlob): Blob {
  if (!value || typeof value.type !== 'string' || typeof value.data !== 'string') throw new Error('Invalid file in GitHub backup.');
  const binary = atob(value.data);
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  return new Blob([bytes], { type: value.type });
}

export async function exportPresentationBackup(): Promise<PresentationBackup> {
  const boards = await loadPdfBoards();
  const [pdfs, geometry, rules, hybridProofs] = await Promise.all([
    Promise.all([...boards.map(board => board.id), ...workspaceProofSlots].map(async id => {
      const file = await loadPresentationPdf(id);
      return file ? { id, file: await encodeBlob(file) } : null;
    })),
    loadPresentationGraphics('geometry'),
    loadPresentationGraphics('rules'),
    loadHybridProofs(),
  ]);
  const encodeGraphics = (records: PresentationGraphic[]) => Promise.all(records.map(async record => ({ ...record, image: await encodeBlob(record.image) })));
  const layout = await loadTabLayout();
  return { version: 1, boards, ...layout, pdfs: pdfs.filter((item): item is NonNullable<typeof item> => item !== null), geometry: await encodeGraphics(geometry), rules: await encodeGraphics(rules),
    hybridProofs: await Promise.all(hybridProofs.map(async proof => ({ ...proof, image: await encodeBlob(proof.image) }))) };
}

export async function importPresentationBackup(backup: PresentationBackup): Promise<void> {
  if (backup?.version !== 1 || !Array.isArray(backup.boards) || !Array.isArray(backup.pdfs) || !Array.isArray(backup.geometry) || !Array.isArray(backup.rules)
    || backup.boards.some(board => !board || typeof board.id !== 'string' || typeof board.title !== 'string')
    || new Set(backup.boards.map(board => board.id)).size !== backup.boards.length
    || backup.boards.some(board => ['boards', 'tabOrder', 'hiddenPublished', ...workspaceProofSlots, ...BUILT_IN_BOARD_IDS].includes(board.id))
    || (backup.hiddenPublished !== undefined && (!Array.isArray(backup.hiddenPublished) || backup.hiddenPublished.some(id => typeof id !== 'string')))
    || (backup.tabOrder !== undefined && (!Array.isArray(backup.tabOrder) || backup.tabOrder.some(id => typeof id !== 'string')))) throw new Error('Invalid GitHub board backup.');
  const ids = new Set([...backup.boards.map(board => board.id), ...workspaceProofSlots]);
  const pdfs = backup.pdfs.map(item => {
    if (!item || !ids.has(item.id)) throw new Error('Invalid PDF board in backup.');
    return { id: item.id, file: decodeBlob(item.file) };
  });
  const decodeGraphics = (records: PresentationBackup['geometry']) => records.map(record => {
    if (!record || typeof record.typology !== 'string' || typeof record.name !== 'string') throw new Error('Invalid graphic in backup.');
    return { ...record, image: decodeBlob(record.image) };
  });
  const geometry = decodeGraphics(backup.geometry), rules = decodeGraphics(backup.rules);
  const hybridProofs = backup.hybridProofs?.map(proof => {
    if (!proof || typeof proof.slot !== 'string' || typeof proof.name !== 'string') throw new Error('Invalid hybrid proof in backup.');
    return { ...proof, image: decodeBlob(proof.image) };
  });
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['pdfBoard', 'geometry', 'graphics', 'hybridProofs'], 'readwrite', { durability: 'strict' });
      if (hybridProofs) {
        const store = tx.objectStore('hybridProofs');
        store.clear();
        for (const proof of hybridProofs) store.put(proof);
      }
      const pdfStore = tx.objectStore('pdfBoard');
      pdfStore.clear();
      pdfStore.put(backup.boards.map(boardRecord), 'boards');
      if (backup.hiddenPublished) pdfStore.put(backup.hiddenPublished, 'hiddenPublished');
      if (validGroups(backup.tabGroups)) pdfStore.put(backup.tabGroups, 'tabOrder');
      else if (backup.tabOrder) pdfStore.put(backup.tabOrder, 'tabOrder');
      for (const item of pdfs) pdfStore.put(item.file, item.id);
      for (const [name, records] of [['geometry', geometry], ['graphics', rules]] as const) {
        const store = tx.objectStore(name);
        store.clear();
        for (const record of records) store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Could not restore presentation boards.'));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export type PublishedGraphic = { typology: PrototypeTypologyId; name: string; url: string };
export type PublishedHybridProof = Omit<HybridProof, 'image'> & { url: string };
export type PublishedPresentation = TabLayout & { boards: PdfBoard[]; pdfs: { id: string; url: string }[]; geometry: PublishedGraphic[]; rules: PublishedGraphic[]; lobbyProofs?: PublishedGraphic[]; lobbyIsos?: PublishedGraphic[]; hybridProofs?: PublishedHybridProof[] };
export async function loadPublishedPresentation(signal?: AbortSignal): Promise<PublishedPresentation | null> {
  const response = await fetch("/presentation-assets/index.json", { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load the published presentation.");
  return response.json();
}
export async function loadPdfBoards(publishedBoards?: PdfBoard[], collection?: BoardCollection): Promise<PdfBoard[]> {
  const db = await openStore(collection);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('pdfBoard', 'readonly');
      const store = tx.objectStore('pdfBoard');
      const request = store.get('boards');
      const hidden = store.get('hiddenPublished');
      tx.oncomplete = () => {
        const localBoards = (request.result as PdfBoard[] | undefined)?.map(boardRecord) ?? [];
        const excluded = new Set<string>(hidden.result);
        for (const board of localBoards) excluded.add(board.id);
        const additions = (publishedBoards ?? []).filter(board => !excluded.has(board.id));
        if (!localBoards.length && !additions.length && (collection === '18x18' || !request.result)) {
          resolve([{ id: 'current', title: 'Blank Board' }]);
          return;
        }
        resolve([...localBoards, ...additions.map(boardRecord)]);
      };
      tx.onabort = () => reject(tx.error ?? new Error('Could not read saved boards.'));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function savePdfBoards(boards: PdfBoard[], collection?: BoardCollection) {
  const db = await openStore(collection);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdfBoard', 'readwrite', { durability: 'strict' });
      tx.objectStore('pdfBoard').put(boards.map(boardRecord), 'boards');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
/** Commit the files, titles and group positions together, including multi-file drops. */
export async function saveBoardLayout(boards: PdfBoard[], groups: string[][], options: {
  collection?: BoardCollection;
  files?: Map<string, Blob>;
  deletedId?: string;
  hidePublished?: boolean;
  initialHidden?: string[];
  restoredId?: string;
} = {}) {
  const { collection, files, deletedId } = options;
  const db = await openStore(collection);
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('pdfBoard', 'readwrite', { durability: 'strict' });
    const store = tx.objectStore('pdfBoard');
    try {
      if (deletedId) store.delete(deletedId);
      if (options.initialHidden?.length || (deletedId && options.hidePublished) || options.restoredId) {
        const hidden = store.get('hiddenPublished');
        hidden.onsuccess = () => {
          const ids = new Set<string>(hidden.result ?? options.initialHidden);
          if (deletedId && options.hidePublished) ids.add(deletedId);
          if (options.restoredId) ids.delete(options.restoredId);
          store.put([...ids], 'hiddenPublished');
        };
      }
      for (const [id, file] of files ?? []) store.put(file, id);
      store.put(boards.map(boardRecord), 'boards');
      store.put(collection === '18x18' ? groups.flat() : groups, 'tabOrder');
    } catch (error) {
      tx.abort();
      reject(error);
    }
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Could not save the board layout.'));
  });
}
export async function loadTabLayout(collection?: BoardCollection): Promise<TabLayout | null> {
  const db = await openStore(collection);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('pdfBoard', 'readonly');
      const store = tx.objectStore('pdfBoard');
      const request = store.get('tabOrder');
      const hidden = store.get('hiddenPublished');
      tx.oncomplete = () => {
        const value = request.result;
        const hiddenPublished: string[] = hidden.result ?? [];
        if (validGroups(value)) resolve({ tabGroups: value, tabOrder: value.flat(), hiddenPublished });
        else resolve(Array.isArray(value) && value.every(id => typeof id === 'string') ? { tabOrder: value, hiddenPublished } : null);
      };
      tx.onabort = () => reject(tx.error);
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function deletePresentationPdf() {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('pdfBoard', 'readwrite');
      transaction.objectStore('pdfBoard').delete('current');
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error('Could not clear the PDF board.'));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
