/** An answer that has not reached the server yet. It stays until the answer is saved. */
export interface Draft {
  roundId: string;
  questionId: string;
  choice: number | null;
  text?: string;
  audio?: Blob;
  durationMs?: number;
  /** Set once the server has accepted the upload, so a retry skips it. */
  mediaId?: string;
}

const DB = "spotlight";
const STORE = "drafts";
const fallback = new Map<string, Draft>();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "roundId" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveDraft(draft: Draft): Promise<void> {
  fallback.set(draft.roundId, draft);
  await run("readwrite", (s) => s.put(draft)).catch(() => undefined);
}

export async function loadDraft(roundId: string): Promise<Draft | null> {
  const stored = await run<Draft | undefined>("readonly", (s) => s.get(roundId)).catch(() => undefined);
  return stored ?? fallback.get(roundId) ?? null;
}

export async function dropDraft(roundId: string): Promise<void> {
  fallback.delete(roundId);
  await run("readwrite", (s) => s.delete(roundId)).catch(() => undefined);
}
