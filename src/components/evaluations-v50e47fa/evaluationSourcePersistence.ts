
import { EVALUATION_STORAGE_PREFIX, evaluationLocalStorage } from "./evaluationStorage";
import { packEvaluationSource, unpackEvaluationSource, type EvaluationSourceState } from "./evaluationSourceState";

type Snapshot = { savedAt: number; source: EvaluationSourceState };
const DATABASE = EVALUATION_STORAGE_PREFIX + "source-geometry";
const STORE = "sessions";
const KEY = "active";
const FALLBACK = "source-session-fallback-v2";
let opening: Promise<IDBDatabase> | undefined;

function database() {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is unavailable"));
      return;
    }
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("The Evaluations source database is blocked"));
  }).catch(error => { opening = undefined; throw error; });
  return opening;
}

async function indexedSnapshot(): Promise<Snapshot | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
    request.onsuccess = () => resolve(request.result as Snapshot | undefined);
    request.onerror = () => reject(request.error);
  });
}

function localFallback(): Snapshot | undefined {
  try {
    const stored = JSON.parse(evaluationLocalStorage.getItem(FALLBACK) ?? "null");
    if (!stored || !Number.isFinite(stored.savedAt) || typeof stored.data !== "string") return;
    const source = unpackEvaluationSource(stored.data);
    if (source) return { savedAt: stored.savedAt, source };
  } catch { /* Legacy and IndexedDB copies are independent. */ }
}

export async function loadEvaluationSources(): Promise<EvaluationSourceState | null> {
  const local = localFallback();
  const stored = await indexedSnapshot().catch(() => undefined);
  if (local && (!stored || local.savedAt > stored.savedAt)) return local.source;
  return stored?.source ?? unpackEvaluationSource(evaluationLocalStorage.getItem("source-session"));
}

/** Write a complete source snapshot atomically. Spatial reviews keep their existing keys. */
export async function saveEvaluationSources(source: EvaluationSourceState): Promise<void> {
  const savedAt = Date.now();
  try {
    const db = await database();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
      transaction.objectStore(STORE).put({ savedAt, source } satisfies Snapshot, KEY);
    });
  } catch {
    // A private browser may disable IndexedDB. Preserve the previous snapshot
    // if local storage also rejects a write; no unrelated key is evicted.
    evaluationLocalStorage.setItem(FALLBACK, JSON.stringify({ savedAt, data: packEvaluationSource(source) }));
  }
}
