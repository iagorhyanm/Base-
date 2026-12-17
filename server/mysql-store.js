/** Store do núcleo sobre MySQL/MariaDB (Hostinger). */
import mysql from "mysql2/promise";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

export async function createMysqlStore(config) {
  const pool = mysql.createPool({ ...config, connectionLimit: 8, charset: "utf8mb4", supportBigNumbers: true, bigNumberStrings: false });

  // Migrações: roda todos os .sql em ordem (são idempotentes).
  const dir = join(here, "migrations");
  for (const f of (await readdir(dir)).filter((x) => x.endsWith(".sql")).sort()) {
    const sql = await readFile(join(dir, f), "utf8");
    for (const stmt of sql.split(/;\s*\n/).map((x) => x.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean)) {
      try {
        await pool.query(stmt);
      } catch (e) {
        // ALTER já aplicado antes: coluna ou índice já existe.
        if (!["ER_DUP_FIELDNAME", "ER_DUP_KEYNAME"].includes(e.code)) throw e;
      }
    }
  }

  const toDoc = (r) => ({ id: r.id, col: r.col, device: r.device, ref: r.ref, uniq: r.uniq, data: JSON.parse(r.data), created: Number(r.created), updated: Number(r.updated) });
  const toDev = (r) => ({ id: r.id, keyHash: r.key_hash, nickname: r.nickname, email: r.email ?? null, passHash: r.pass_hash ?? null, profile: JSON.parse(r.profile), created: Number(r.created), lastSeen: Number(r.last_seen) });

  return {
    pool,
    async getDevice(id) {
      const [rows] = await pool.query("SELECT * FROM devices WHERE id = ?", [id]);
      return rows[0] ? toDev(rows[0]) : null;
    },
    async putDevice(d) {
      await pool.query(
        `INSERT INTO devices (id, key_hash, nickname, pg, profile, created, last_seen, email, pass_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE nickname = VALUES(nickname), pg = VALUES(pg), profile = VALUES(profile), email = VALUES(email), pass_hash = VALUES(pass_hash)`,
        [d.id, d.keyHash ?? "", d.nickname, d.profile?.pg ?? "", JSON.stringify(d.profile ?? {}), d.created, d.lastSeen ?? d.created, d.email ?? null, d.passHash ?? null],
      );
    },
    async getDeviceByEmail(email) {
      const [rows] = await pool.query("SELECT * FROM devices WHERE email = ?", [email]);
      return rows[0] ? toDev(rows[0]) : null;
    },
    async listDevices() {
      const [rows] = await pool.query("SELECT * FROM devices ORDER BY created");
      return rows.map(toDev);
    },
    async deleteDevice(id) {
      await pool.query("DELETE FROM devices WHERE id = ?", [id]);
      await pool.query("DELETE FROM sessions WHERE account = ?", [id]);
    },
    async putSession(s) {
      await pool.query("INSERT INTO sessions (hash, account, created) VALUES (?, ?, ?)", [s.hash, s.account, s.created]);
    },
    async getSession(hash) {
      const [rows] = await pool.query("SELECT * FROM sessions WHERE hash = ?", [hash]);
      return rows[0] ? { hash: rows[0].hash, account: rows[0].account, created: Number(rows[0].created) } : null;
    },
    async deleteSession(hash) {
      await pool.query("DELETE FROM sessions WHERE hash = ?", [hash]);
    },
    async deleteSessionsOf(account) {
      await pool.query("DELETE FROM sessions WHERE account = ?", [account]);
    },
    async deleteCol(col, { keepIds = [], keepRefs = [], onlyRef } = {}) {
      let sql = "DELETE FROM docs WHERE col = ?";
      const args = [col];
      if (onlyRef !== undefined) { sql += " AND ref = ?"; args.push(onlyRef); }
      if (keepIds.length) { sql += ` AND id NOT IN (${keepIds.map(() => "?").join(",")})`; args.push(...keepIds); }
      if (keepRefs.length) { sql += ` AND ref NOT IN (${keepRefs.map(() => "?").join(",")})`; args.push(...keepRefs); }
      const [r] = await pool.query(sql, args);
      return r.affectedRows ?? 0;
    },
    async touchDevice(id, t) {
      await pool.query("UPDATE devices SET last_seen = ? WHERE id = ?", [t, id]);
    },
    async countDevices({ seenSince, pg }) {
      const [rows] = seenSince
        ? await pool.query("SELECT COUNT(*) n FROM devices WHERE last_seen >= ?", [seenSince])
        : await pool.query("SELECT COUNT(*) n FROM devices WHERE pg = ?", [pg]);
      return Number(rows[0].n);
    },
    async getDoc(id) {
      const [rows] = await pool.query("SELECT * FROM docs WHERE id = ?", [id]);
      return rows[0] ? toDoc(rows[0]) : null;
    },
    async findDocs(col, q = {}) {
      const where = ["col = ?"];
      const args = [col];
      if (q.ref !== undefined) { where.push("ref = ?"); args.push(q.ref); }
      if (q.refs) {
        if (!q.refs.length) return [];
        where.push(`ref IN (${q.refs.map(() => "?").join(",")})`);
        args.push(...q.refs);
      }
      if (q.refPrefix) { where.push("ref LIKE ?"); args.push(q.refPrefix.replace(/[%_]/g, "\\$&") + "%"); }
      if (q.uniqPrefix) { where.push("uniq LIKE ?"); args.push(q.uniqPrefix.replace(/[%_]/g, "\\$&") + "%"); }
      if (q.device) { where.push("device = ?"); args.push(q.device); }
      let sql = `SELECT * FROM docs WHERE ${where.join(" AND ")} ORDER BY created ${q.order === "desc" ? "DESC" : "ASC"}, id`;
      if (q.limit) { sql += " LIMIT ?"; args.push(Number(q.limit)); }
      const [rows] = await pool.query(sql, args);
      return rows.map(toDoc);
    },
    async countDocs(col, { since }) {
      const [rows] = await pool.query("SELECT COUNT(*) n FROM docs WHERE col = ? AND created >= ?", [col, since]);
      return Number(rows[0].n);
    },
    async insertDoc(d) {
      try {
        await pool.query("INSERT INTO docs (id, col, device, ref, uniq, data, created, updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [d.id, d.col, d.device, d.ref, d.uniq, JSON.stringify(d.data), d.created, d.updated]);
      } catch (e) {
        if (e.code === "ER_DUP_ENTRY") throw Object.assign(new Error("dup"), { code: "DUP" });
        throw e;
      }
    },
    async updateDoc(id, data, t) {
      await pool.query("UPDATE docs SET data = ?, updated = ? WHERE id = ?", [JSON.stringify(data), t, id]);
    },
    async deleteDoc(id) {
      await pool.query("DELETE FROM docs WHERE id = ?", [id]);
    },
    async addChange(topics) {
      const t = Date.now();
      await pool.query(`INSERT INTO changes (topic, created) VALUES ${topics.map(() => "(?, ?)").join(",")}`, topics.flatMap((x) => [x, t]));
    },
    async changesAfter(after) {
      const [rows] = await pool.query("SELECT id, topic FROM changes WHERE id > ? ORDER BY id LIMIT 500", [Number(after) || 0]);
      let version = Number(after) || 0;
      if (rows.length) version = Number(rows[rows.length - 1].id);
      else if (!after) {
        const [m] = await pool.query("SELECT COALESCE(MAX(id), 0) v FROM changes");
        version = Number(m[0].v);
      }
      return { version, topics: [...new Set(rows.map((r) => r.topic))], now: Date.now() };
    },
    async latestVersion() {
      const [m] = await pool.query("SELECT COALESCE(MAX(id), 0) v FROM changes");
      return Number(m[0].v);
    },
    async trimChanges() {
      await pool.query("DELETE FROM changes WHERE created < ?", [Date.now() - 6 * 3600_000]);
    },
    async putFile(f) {
      await pool.query("INSERT INTO files (id, device, mime, body, created) VALUES (?, ?, ?, ?, ?)", [f.id, f.device, f.mime, f.body, f.created]);
    },
    async getFile(id) {
      const [rows] = await pool.query("SELECT mime, body, device, size, chunks FROM files WHERE id = ?", [id]);
      const r = rows[0];
      return r ? { mime: r.mime, body: r.body, device: r.device, size: r.size == null ? null : Number(r.size), chunks: r.chunks == null ? null : Number(r.chunks) } : null;
    },
    /** Arquivo grande: a linha em `files` (sem corpo) e os pedaços em `file_chunks`. */
    async startBigFile(f) {
      await pool.query("INSERT INTO files (id, device, mime, body, created, size, chunks) VALUES (?, ?, ?, '', ?, ?, ?)", [f.id, f.device, f.mime, f.created, f.size, f.chunks]);
    },
    async putChunk(id, n, body) {
      await pool.query("REPLACE INTO file_chunks (file_id, n, body) VALUES (?, ?, ?)", [id, n, body]);
    },
    async getChunk(id, n) {
      const [rows] = await pool.query("SELECT body FROM file_chunks WHERE file_id = ? AND n = ?", [id, n]);
      return rows[0]?.body ?? null;
    },
  };
}
