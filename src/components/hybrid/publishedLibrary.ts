import slots from "./publishedSlots.json";
import type { StoredForm } from "./hybrid.worker";

type PublishedSlot = Omit<StoredForm, "mesh"> & { slot: string; url: string };

// Only initialize an empty library. Clearing a slot keeps its model in the repository.
export async function initializePublishedLibrary(db: IDBDatabase) {
  const read = db.transaction(["forms", "repository"]);
  const forms = read.objectStore("forms").count();
  const repository = read.objectStore("repository").count();
  await new Promise<void>((resolve, reject) => {
    read.oncomplete = () => resolve();
    read.onabort = () => reject(read.error);
  });
  if (forms.result || repository.result) return;

  const entries = await Promise.all((slots as PublishedSlot[]).map(async ({ slot, url, ...form }) => {
    const response = await fetch(url);
    if (!response.ok) throw Error("Could not load " + slot);
    const mesh = await response.json();
    mesh.positions = new Float32Array(mesh.positions);
    mesh.normals = new Float32Array(mesh.normals);
    mesh.id = "published-" + slot;
    return { slot, value: { ...form, mesh } };
  }));

  // Check again in the write transaction in case another tab finished first.
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["forms", "repository"], "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const store = tx.objectStore("forms");
    const count = store.count();
    const library = tx.objectStore("repository").count();
    library.onsuccess = () => {
      if (!count.result && !library.result) {
        for (const { slot, value } of entries) store.add(value, slot);
      }
    };
  });
}
