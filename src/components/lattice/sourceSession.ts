import type { ImportedObj, UnitName, UpAxisMode } from "./types";

export type SourceSession = {
  meshes: ImportedObj[];
  assignments: Record<string, string | null>;
  unit: UnitName;
  upAxisMode: UpAxisMode;
};

// Structured cloning preserves binary vertex buffers without a JSON expansion.
let connection: Promise<IDBDatabase> | undefined;
function openDatabase() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("luv-lattice-sources", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("registry");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
    }).catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

export async function readSourceSession(): Promise<SourceSession | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("registry", "readonly");
    const request = tx.objectStore("registry").get("current");
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export async function saveSourceSession(session: SourceSession): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("registry", "readwrite");
    tx.objectStore("registry").put(session, "current");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
