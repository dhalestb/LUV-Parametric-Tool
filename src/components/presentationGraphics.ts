import type { PrototypeTypologyId } from "./amphitheaterPrototype";

export type PresentationGraphic = { typology: PrototypeTypologyId; name: string; image: Blob };
export type PresentationBoard = 'blank' | 'geometry' | 'rules' | 'lobby-proofs' | 'lobby-isos';
const storeName = (board: PresentationBoard) => board === 'geometry' ? 'geometry' : board === 'lobby-proofs' ? 'lobbyProofs' : board === 'lobby-isos' ? 'lobbyProofIsos' : 'graphics';
let databasePromise: Promise<IDBDatabase> | null = null;
function openStore(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open("composition-presentation", 6);
    request.onupgradeneeded = (event) => {
      const db = request.result;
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
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); databasePromise = null; };
      db.onclose = () => { if (databasePromise) databasePromise = null; };
      resolve(db);
    };
    request.onerror = () => { databasePromise = null; reject(request.error ?? new Error("Could not open presentation storage.")); };
  });
  return databasePromise;
}
export async function savePresentationGraphic(typology: PrototypeTypologyId, name: string, image: Blob, board: PresentationBoard = 'rules') {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName(board), "readwrite");
      transaction.objectStore(storeName(board)).put({ typology, name, image });
      transaction.oncomplete = () => resolve();
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("Could not save graphic."));
    });
    if (typeof BroadcastChannel !== "undefined") { const channel = new BroadcastChannel("composition-presentation"); channel.postMessage("updated"); channel.close(); }
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function loadPresentationGraphics(board: PresentationBoard = 'rules'): Promise<PresentationGraphic[]> {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName(board), "readonly").objectStore(storeName(board)).getAll();
      request.onsuccess = () => resolve(request.result as PresentationGraphic[]);
      request.onerror = () => reject(request.error ?? new Error("Could not load graphics."));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function savePresentationPdf(file: Blob, id = 'current') {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('pdfBoard', 'readwrite');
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
export async function loadPresentationPdfs(ids: string[]): Promise<Map<string, Blob>> {
  const unique = [...new Set(ids)];
  const db = await openStore();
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
export const BUILT_IN_BOARD_IDS = ['geometry', 'rules', 'lobby-proofs', 'video'] as const;
/** Keep a saved sequence, then append any PDF or built-in tab that is missing. */
export function resolveTabOrder(saved: string[] | null | undefined, pdfIds: string[]) {
  const allowed = new Set<string>([...pdfIds, ...BUILT_IN_BOARD_IDS]);
  const next: string[] = [];
  for (const id of saved ?? []) if (allowed.has(id) && !next.includes(id)) next.push(id);
  for (const id of [...pdfIds, ...BUILT_IN_BOARD_IDS]) if (!next.includes(id)) next.push(id);
  return next;
}
function boardRecord(board: PdfBoard): PdfBoard {
  return { id: board.id, title: board.title };
}
type EncodedBlob = { type: string; data: string };
export type PresentationBackup = {
  version: 1;
  boards: PdfBoard[];
  tabOrder?: string[];
  pdfs: { id: string; file: EncodedBlob }[];
  geometry: { typology: PrototypeTypologyId; name: string; image: EncodedBlob }[];
  rules: { typology: PrototypeTypologyId; name: string; image: EncodedBlob }[];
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
  const [pdfs, geometry, rules] = await Promise.all([
    Promise.all(boards.map(async board => {
      const file = await loadPresentationPdf(board.id);
      return file ? { id: board.id, file: await encodeBlob(file) } : null;
    })),
    loadPresentationGraphics('geometry'),
    loadPresentationGraphics('rules'),
  ]);
  const encodeGraphics = (records: PresentationGraphic[]) => Promise.all(records.map(async record => ({ ...record, image: await encodeBlob(record.image) })));
  const tabOrder = await loadTabOrder();
  return { version: 1, boards, ...(tabOrder ? { tabOrder } : {}), pdfs: pdfs.filter((item): item is NonNullable<typeof item> => item !== null), geometry: await encodeGraphics(geometry), rules: await encodeGraphics(rules) };
}

export async function importPresentationBackup(backup: PresentationBackup): Promise<void> {
  if (backup?.version !== 1 || !Array.isArray(backup.boards) || !Array.isArray(backup.pdfs) || !Array.isArray(backup.geometry) || !Array.isArray(backup.rules)
    || backup.boards.some(board => !board || typeof board.id !== 'string' || typeof board.title !== 'string')
    || new Set(backup.boards.map(board => board.id)).size !== backup.boards.length
    || backup.boards.some(board => ['boards', 'tabOrder', 'geometry', 'rules', 'lobby-proofs', 'video'].includes(board.id))
    || (backup.tabOrder !== undefined && (!Array.isArray(backup.tabOrder) || backup.tabOrder.some(id => typeof id !== 'string')))) throw new Error('Invalid GitHub board backup.');
  const ids = new Set(backup.boards.map(board => board.id));
  const pdfs = backup.pdfs.map(item => {
    if (!item || !ids.has(item.id)) throw new Error('Invalid PDF board in backup.');
    return { id: item.id, file: decodeBlob(item.file) };
  });
  const decodeGraphics = (records: PresentationBackup['geometry']) => records.map(record => {
    if (!record || typeof record.typology !== 'string' || typeof record.name !== 'string') throw new Error('Invalid graphic in backup.');
    return { ...record, image: decodeBlob(record.image) };
  });
  const geometry = decodeGraphics(backup.geometry), rules = decodeGraphics(backup.rules);
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['pdfBoard', 'geometry', 'graphics'], 'readwrite');
      const pdfStore = tx.objectStore('pdfBoard');
      pdfStore.clear();
      pdfStore.put(backup.boards.map(boardRecord), 'boards');
      if (backup.tabOrder) pdfStore.put(backup.tabOrder, 'tabOrder');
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
export type PublishedPresentation = { boards: PdfBoard[]; tabOrder?: string[]; pdfs: { id: string; url: string }[]; geometry: PublishedGraphic[]; rules: PublishedGraphic[]; lobbyProofs?: PublishedGraphic[]; lobbyIsos?: PublishedGraphic[] };
export async function loadPublishedPresentation(signal?: AbortSignal): Promise<PublishedPresentation | null> {
  const response = await fetch("/presentation-assets/index.json", { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load the published presentation.");
  return response.json();
}
export async function loadPdfBoards(publishedBoards?: PdfBoard[]): Promise<PdfBoard[]> {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('pdfBoard', 'readonly').objectStore('pdfBoard').get('boards');
      request.onsuccess = () => {
        const localBoards = (request.result as PdfBoard[] | undefined)?.map(boardRecord);
        if (!localBoards) { resolve((publishedBoards?.length ? publishedBoards : [{id:'current', title:'Blank Board'}]).map(boardRecord)); return; }
        const ids = new Set(localBoards.map(board => board.id));
        resolve([...localBoards, ...(publishedBoards ?? []).filter(board => !ids.has(board.id)).map(boardRecord)]);
      };
      request.onerror = () => reject(request.error);
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function savePdfBoards(boards: PdfBoard[]) {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdfBoard', 'readwrite');
      tx.objectStore('pdfBoard').put(boards.map(boardRecord), 'boards');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
/** Delete a PDF and its tab together so a failed write cannot leave them inconsistent. */
export async function deletePdfBoard(id: string, boards: PdfBoard[]) {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdfBoard', 'readwrite');
      const store = tx.objectStore('pdfBoard');
      store.delete(id);
      store.put(boards.map(boardRecord), 'boards');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Could not delete the PDF board.'));
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function loadTabOrder(): Promise<string[] | null> {
  const db = await openStore();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('pdfBoard', 'readonly').objectStore('pdfBoard').get('tabOrder');
      request.onsuccess = () => {
        const value = request.result;
        resolve(Array.isArray(value) && value.every((id: unknown) => typeof id === 'string') ? value as string[] : null);
      };
      request.onerror = () => reject(request.error);
    });
  } finally { /* Keep the database open so the next slide does not pay to reconnect. */ }
}
export async function saveTabOrder(order: string[]) {
  const db = await openStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('pdfBoard', 'readwrite');
      tx.objectStore('pdfBoard').put(order, 'tabOrder');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Could not save the board order.'));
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
