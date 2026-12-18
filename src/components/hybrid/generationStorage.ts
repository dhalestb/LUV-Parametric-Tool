export function openHybridLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("hybrid-generation", 2);
    request.onupgradeneeded = () => {
      for (const store of ["forms", "repository"]) {
        if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openInteriorLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("interior-generation", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("forms");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readSlot<T>(slot: string, library: "hybrid" | "interior"): Promise<T | undefined> {
  const db = await (library === "hybrid" ? openHybridLibrary() : openInteriorLibrary());
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("forms").objectStore("forms").get(slot);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export function interiorDraftKey(slot: string) {
  return slot + ":draft";
}

export async function saveInteriorSlot<T>(slot: string, form: T, kind: "draft" | "result"): Promise<void> {
  const db = await openInteriorLibrary();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("forms", "readwrite", { durability: "strict" });
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      const store = transaction.objectStore("forms");
      store.put(form, kind === "draft" ? interiorDraftKey(slot) : slot);
      if (kind === "result") store.delete(interiorDraftKey(slot));
    });
  } finally { db.close(); }
}
