import type { State } from './types.ts';

/** Keeps the trial in this browser. Pictures are too large for localStorage. */
const name = 'portfolio-admin-trial';
const version = 1;

const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open(name, version);
    ask.onupgradeneeded = () => ask.result.createObjectStore('state');
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });

async function run<T>(mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((done, fail) => {
      const work = db.transaction('state', mode);
      const ask = use(work.objectStore('state'));
      work.oncomplete = () => done(ask.result);
      work.onerror = () => fail(work.error);
      work.onabort = () => fail(work.error);
    });
  } finally {
    db.close();
  }
}

export const readKept = () => run<State | undefined>('readonly', (s) => s.get('now'));
export const keep = (state: State) => run('readwrite', (s) => s.put(state, 'now'));
export const forget = () => run('readwrite', (s) => s.delete('now'));
