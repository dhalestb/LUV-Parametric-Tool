// Check and insert in one transaction so concurrent restores preserve the local record.
export async function restoreGeometryRecord<T>(
  db: IDBDatabase, storeName: string, id: string, value: T, matches: (existing: T) => boolean,
) {
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.get(id);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? Error('A different local geometry record already uses ' + id));
      request.onsuccess = () => {
        if (request.result === undefined) {
          if (store.keyPath === null) store.add(value, id);
          else store.add(value);
        } else if (!matches(request.result)) transaction.abort();
      };
    });
  } finally {
    db.close();
  }
}
