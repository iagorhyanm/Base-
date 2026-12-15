/**
 * Cópia local (SQLite) de tudo o que o programa precisa para funcionar sem internet:
 * letras, ordem do sábado, slides, quizzes, o estado do telão e a fila de envio (outbox).
 */
import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export function openDb(file) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS items (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, dirty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (col, id));
    CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, op TEXT NOT NULL, args TEXT NOT NULL, created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, error TEXT);
  `);
  const q = {
    get: db.prepare("SELECT v FROM kv WHERE k = ?"),
    set: db.prepare("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v"),
    all: db.prepare("SELECT id, data, dirty FROM items WHERE col = ?"),
    put: db.prepare("INSERT INTO items (col, id, data, updated, dirty) VALUES (?, ?, ?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data, updated = excluded.updated, dirty = excluded.dirty"),
    del: db.prepare("DELETE FROM items WHERE col = ? AND id = ?"),
    outAdd: db.prepare("INSERT OR REPLACE INTO outbox (id, op, args, created) VALUES (?, ?, ?, ?)"),
    outAll: db.prepare("SELECT * FROM outbox ORDER BY created"),
    outDel: db.prepare("DELETE FROM outbox WHERE id = ?"),
    outFail: db.prepare("UPDATE outbox SET tries = tries + 1, error = ? WHERE id = ?"),
  };
  return {
    raw: db,
    getKv(k, fallback = null) {
      const r = q.get.get(k);
      return r ? JSON.parse(r.v) : fallback;
    },
    setKv(k, v) {
      q.set.run(k, JSON.stringify(v));
    },
    list(col) {
      return q.all.all(col).map((r) => ({ ...JSON.parse(r.data), _dirty: !!r.dirty }));
    },
    put(col, item, dirty = false) {
      q.put.run(col, item.id, JSON.stringify(item), Date.now(), dirty ? 1 : 0);
    },
    remove(col, id) {
      q.del.run(col, id);
    },
    /**
     * Troca a coleção inteira pelo que veio da nuvem, sem perder o que foi
     * editado aqui e ainda está na fila de envio (dirty).
     */
    replaceCol(col, items) {
      db.transaction(() => {
        const dirty = new Map(q.all.all(col).filter((r) => r.dirty).map((r) => [r.id, r.data]));
        db.prepare("DELETE FROM items WHERE col = ? AND dirty = 0").run(col);
        for (const it of items) if (!dirty.has(it.id)) q.put.run(col, it.id, JSON.stringify(it), Date.now(), 0);
      })();
    },
    outboxAdd(id, op, args) {
      q.outAdd.run(id, op, JSON.stringify(args), Date.now());
    },
    outbox() {
      return q.outAll.all().map((r) => ({ ...r, args: JSON.parse(r.args) }));
    },
    outboxDone(id) {
      q.outDel.run(id);
    },
    outboxFail(id, error) {
      q.outFail.run(String(error).slice(0, 200), id);
    },
    close() {
      db.close();
    },
  };
}
