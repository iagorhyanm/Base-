/**
 * Guarda do Base Lyrics no navegador: tudo em memória (o motor lê sem esperar)
 * e uma cópia no IndexedDB, gravada logo depois de cada mudança.
 * Mesma interface do SQLite do programa (lyrics/engine/db.js).
 */
type Item = { id: string; [k: string]: unknown };
type Row = { data: Item; dirty: boolean };
type OutItem = { id: string; op: string; args: unknown; created: number; tries: number; error: string | null };

const DB_NAME = "base-lyrics";
const STORE = "kv";

function idb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function openWebStore() {
  const db = await idb();
  const kv = new Map<string, unknown>();
  const cols = new Map<string, Map<string, Row>>();
  let outbox: OutItem[] = [];

  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return resolve();
        const k = String(c.key);
        if (k.startsWith("kv:")) kv.set(k.slice(3), c.value);
        else if (k.startsWith("col:")) cols.set(k.slice(4), new Map((c.value as Row[]).map((r) => [r.data.id, r])));
        else if (k === "outbox") outbox = c.value as OutItem[];
        c.continue();
      };
      req.onerror = () => resolve();
    });
  }

  // Grava em lote, logo depois da mudança.
  const pending = new Map<string, unknown>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = (key: string, value: unknown) => {
    pending.set(key, value);
    clearTimeout(timer);
    timer = setTimeout(flush, 50);
  };
  function flush() {
    if (!db || !pending.size) return;
    const tx = db.transaction(STORE, "readwrite");
    const st = tx.objectStore(STORE);
    for (const [k, v] of pending) st.put(v, k);
    pending.clear();
  }
  const col = (name: string) => {
    let m = cols.get(name);
    if (!m) cols.set(name, (m = new Map()));
    return m;
  };
  const saveCol = (name: string) => save(`col:${name}`, [...col(name).values()]);
  const saveOut = () => save("outbox", outbox);

  return {
    getKv<T = unknown>(k: string, fallback: T | null = null): T | null {
      return kv.has(k) ? (structuredClone(kv.get(k)) as T) : fallback;
    },
    setKv(k: string, v: unknown) {
      kv.set(k, v);
      save(`kv:${k}`, v);
    },
    list(name: string) {
      return [...col(name).values()].map((r) => ({ ...structuredClone(r.data), _dirty: r.dirty }));
    },
    put(name: string, item: Item, dirty = false) {
      const { _dirty, ...data } = item as Item & { _dirty?: boolean };
      void _dirty;
      col(name).set(data.id, { data: structuredClone(data) as Item, dirty });
      saveCol(name);
    },
    remove(name: string, id: string) {
      col(name).delete(id);
      saveCol(name);
    },
    /** Troca pelo que veio da nuvem, sem perder o que ainda vai subir (dirty). */
    replaceCol(name: string, items: Item[]) {
      const m = col(name);
      const keep = [...m.values()].filter((r) => r.dirty);
      m.clear();
      for (const r of keep) m.set(r.data.id, r);
      for (const it of items) if (!m.has(it.id)) m.set(it.id, { data: it, dirty: false });
      saveCol(name);
    },
    outboxAdd(id: string, op: string, args: unknown) {
      outbox = outbox.filter((o) => o.id !== id);
      outbox.push({ id, op, args, created: Date.now(), tries: 0, error: null });
      saveOut();
    },
    outbox() {
      return outbox.map((o) => ({ ...o }));
    },
    outboxDone(id: string) {
      outbox = outbox.filter((o) => o.id !== id);
      saveOut();
    },
    outboxFail(id: string, error: string) {
      const o = outbox.find((x) => x.id === id);
      if (o) {
        o.tries++;
        o.error = String(error).slice(0, 200);
        saveOut();
      }
    },
    close() {
      flush();
      db?.close();
    },
  };
}
