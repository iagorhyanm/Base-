/**
 * Banco do MODO DEMO: o mesmo núcleo do servidor (shared/core.js) rodando no
 * navegador, com os dados no localStorage. As abas se avisam pelo BroadcastChannel.
 */
type Doc = { id: string; col: string; device: string; ref: string; uniq: string | null; data: unknown; created: number; updated: number };
type Device = { id: string; keyHash: string; nickname: string; email?: string | null; passHash?: string | null; profile: Record<string, unknown>; created: number; lastSeen: number };
type Session = { hash: string; account: string; created: number };
type Db = { devices: Record<string, Device>; docs: Record<string, Doc>; changes: { id: number; topic: string; created: number }[]; seq: number; sessions?: Record<string, Session> };

const KEY = "base21:demo:v3";
export const demoChannel: BroadcastChannel | null = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("base21-demo") : null;
const localListeners = new Set<(topics: string[]) => void>();
export const onDemoChange = (fn: (topics: string[]) => void) => {
  localListeners.add(fn);
  return () => localListeners.delete(fn);
};

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* começa vazio */
  }
  return { devices: {}, docs: {}, changes: [], seq: 0 };
}
function save(db: Db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    throw new Error("Sem espaço no aparelho para salvar. Tente uma imagem menor.");
  }
}

export function createDemoStore() {
  return {
    async getDevice(id: string) {
      return load().devices[id] ?? null;
    },
    async putDevice(d: Device) {
      const db = load();
      db.devices[d.id] = { ...db.devices[d.id], ...d };
      save(db);
    },
    async getDeviceByEmail(email: string) {
      return Object.values(load().devices).find((d) => d.email === email) ?? null;
    },
    async listDevices() {
      return Object.values(load().devices).sort((a, b) => a.created - b.created);
    },
    async deleteDevice(id: string) {
      const db = load();
      delete db.devices[id];
      for (const [h, s] of Object.entries(db.sessions ?? {})) if (s.account === id) delete db.sessions![h];
      save(db);
    },
    async putSession(s: Session) {
      const db = load();
      db.sessions = { ...(db.sessions ?? {}), [s.hash]: s };
      save(db);
    },
    async getSession(hash: string) {
      return load().sessions?.[hash] ?? null;
    },
    async deleteSession(hash: string) {
      const db = load();
      if (db.sessions) delete db.sessions[hash];
      save(db);
    },
    async deleteSessionsOf(account: string) {
      const db = load();
      for (const [h, s] of Object.entries(db.sessions ?? {})) if (s.account === account) delete db.sessions![h];
      save(db);
    },
    async deleteCol(col: string, { keepIds = [], keepRefs = [], onlyRef }: { keepIds?: string[]; keepRefs?: string[]; onlyRef?: string } = {}) {
      const db = load();
      let n = 0;
      for (const d of Object.values(db.docs)) {
        if (onlyRef !== undefined && d.ref !== onlyRef) continue;
        if (d.col === col && !keepIds.includes(d.id) && !keepRefs.includes(d.ref)) {
          delete db.docs[d.id];
          n++;
        }
      }
      save(db);
      return n;
    },
    async touchDevice(id: string, t: number) {
      const db = load();
      if (db.devices[id]) db.devices[id].lastSeen = t;
      save(db);
    },
    async countDevices({ seenSince, pg }: { seenSince?: number; pg?: string }) {
      const all = Object.values(load().devices);
      return seenSince ? all.filter((d) => d.lastSeen >= seenSince).length : all.filter((d) => d.profile?.pg === pg).length;
    },
    async getDoc(id: string) {
      return load().docs[id] ?? null;
    },
    async findDocs(col: string, q: { ref?: string; refs?: string[]; device?: string; limit?: number; order?: string; refPrefix?: string; uniqPrefix?: string } = {}) {
      let list = Object.values(load().docs).filter((d) => d.col === col);
      if (q.ref !== undefined) list = list.filter((d) => d.ref === q.ref);
      if (q.refs) list = list.filter((d) => q.refs!.includes(d.ref));
      if (q.refPrefix) list = list.filter((d) => d.ref.startsWith(q.refPrefix!));
      if (q.uniqPrefix) list = list.filter((d) => (d.uniq ?? "").startsWith(q.uniqPrefix!));
      if (q.device) list = list.filter((d) => d.device === q.device);
      list.sort((a, b) => (a.created - b.created) * (q.order === "desc" ? -1 : 1));
      return q.limit ? list.slice(0, q.limit) : list;
    },
    async countDocs(col: string, { since }: { since: number }) {
      return Object.values(load().docs).filter((d) => d.col === col && d.created >= since).length;
    },
    async insertDoc(d: Doc) {
      const db = load();
      if (d.uniq && Object.values(db.docs).some((x) => x.uniq === d.uniq)) throw Object.assign(new Error("dup"), { code: "DUP" });
      db.docs[d.id] = d;
      save(db);
    },
    async updateDoc(id: string, data: unknown, t: number) {
      const db = load();
      if (db.docs[id]) db.docs[id] = { ...db.docs[id], data, updated: t };
      save(db);
    },
    async deleteDoc(id: string) {
      const db = load();
      delete db.docs[id];
      save(db);
    },
    async addChange(topics: string[]) {
      const db = load();
      for (const topic of topics) db.changes.push({ id: ++db.seq, topic, created: Date.now() });
      db.changes = db.changes.slice(-300);
      save(db);
      demoChannel?.postMessage({ topics });
      localListeners.forEach((l) => l(topics));
    },
    async changesAfter(after: number) {
      const db = load();
      const rows = db.changes.filter((c) => c.id > after);
      return { version: db.seq, topics: [...new Set(rows.map((r) => r.topic))], now: Date.now() };
    },
  };
}

export function resetDemo() {
  localStorage.removeItem(KEY);
}
