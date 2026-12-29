// Web Locks serialize edits, but a second browser process can acquire the lock
// before its localStorage events arrive. Keep a digest of the last committed
// value in IndexedDB, whose transactions are ordered across browser processes.
// No progress or bookmark data is duplicated there.
export const key = 'scripture_steps_progress';
const session = key + ':open';
const outOfDate = 'Saved progress is still changing. Close other tabs and reload before trying again.';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(key, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('revision');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function revision(db: IDBDatabase, value?: string): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('revision', value === undefined ? 'readonly' : 'readwrite');
    const store = tx.objectStore('revision');
    const request = value === undefined ? store.get(key) : store.put(value, key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

async function digest(raw: string | null) {
  const bytes = new TextEncoder().encode(raw ?? '');
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(result)).join('.');
}

let database: Promise<IDBDatabase> | undefined;

async function connect() {
  const db = await openDatabase();
  const { held } = await navigator.locks.query();
  // After a fresh start, localStorage is authoritative (including old clients,
  // externally cleared data and interrupted writes).
  if (!held?.some((lock) => lock.name === session))
    await revision(db, await digest(localStorage.getItem(key)));
  await new Promise<void>((resolve, reject) => {
    navigator.locks.request(session, { mode: 'shared' }, () => {
      resolve();
      return new Promise<void>(() => {});
    }).catch(reject);
  });
  return db;
}

export async function withStorage<T>(
  action: (raw: string | null, commit: (next: string) => Promise<void>) => T | Promise<T>,
  signal?: AbortSignal,
) {
  if (!navigator.locks || !globalThis.indexedDB)
    throw Error('Saving requires browser storage and Web Locks on HTTPS or localhost.');
  return navigator.locks.request(key, { signal }, async () => {
    const db = await (database ??= connect());
    const expected = await revision(db);
    let raw = localStorage.getItem(key);
    for (let attempt = 0; await digest(raw) !== expected; attempt++) {
      if (attempt === 12) throw Error(outOfDate);
      await new Promise((resolve) => setTimeout(resolve, 10));
      raw = localStorage.getItem(key);
    }
    signal?.throwIfAborted();
    if (raw !== localStorage.getItem(key)) throw Error(outOfDate);
    return action(raw, async (next) => {
      // Publish the guard first so a failed or interrupted write fails closed.
      await revision(db, await digest(next));
      try {
        signal?.throwIfAborted();
        if (raw !== localStorage.getItem(key)) throw Error(outOfDate);
        localStorage.setItem(key, next);
      } catch (err) {
        await revision(db, expected);
        throw err;
      }
    });
  });
}
