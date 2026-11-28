function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("omni-go-backup", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("settings");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Could not open remembered-file storage."));
  });
}

async function transaction(mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("settings", mode);
    let request;
    try {
      request = operation(tx.objectStore("settings"));
    } catch (error) {
      db.close();
      reject(error);
      return;
    }
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error("Remembered-file storage was interrupted.")); };
  });
}

export const loadRememberedFile = () => transaction("readonly", store => store.get("backup"));
export const saveRememberedFile = value => transaction("readwrite", store => store.put(value, "backup"));
export const forgetRememberedFile = () => transaction("readwrite", store => store.delete("backup"));
