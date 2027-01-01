import type { Waiting } from './sync.ts';
import type { State } from './types.ts';

/**
 * What stays on this device: your own settings of the admin, and edits that are not saved on the
 * server yet. Closing the page without internet loses nothing.
 */
const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open('portfolio-admin', 1);
    ask.onupgradeneeded = () => {
      ask.result.createObjectStore('own');
      // One entry for each item, so two tabs never write over each other's edits.
      ask.result.createObjectStore('waiting', { keyPath: 'id' });
    };
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => fail(ask.error);
  });

async function run<T>(
  store: 'own' | 'waiting',
  mode: IDBTransactionMode,
  use: (s: IDBObjectStore) => IDBRequest<T> | undefined,
) {
  const db = await open();
  try {
    return await new Promise<T | undefined>((done, fail) => {
      const work = db.transaction(store, mode);
      const ask = use(work.objectStore(store));
      work.oncomplete = () => done(ask?.result);
      work.onerror = () => fail(work.error);
      work.onabort = () => fail(work.error);
    });
  } finally {
    db.close();
  }
}

export type Own = Pick<
  State,
  'prefs' | 'messages' | 'trash' | 'schedule' | 'backups' | 'resumes' | 'media'
>;
export const readOwn = () => run<Own | undefined>('own', 'readonly', (s) => s.get('now'));
export const keepOwn = (own: Own) => run('own', 'readwrite', (s) => s.put(own, 'now'));

export const readWaiting = async () =>
  (await run<Waiting[]>('waiting', 'readonly', (s) => s.getAll())) ?? [];
/** Keeps these edits, and lets go of the ones that are saved. */
export const keepWaiting = (list: Waiting[], done: string[]) =>
  run('waiting', 'readwrite', (s) => {
    for (const id of done) s.delete(id);
    for (const w of list) s.put(w);
    return undefined;
  });
