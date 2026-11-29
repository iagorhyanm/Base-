/**
 * Cria ou atualiza as tabelas (collections) do PocketBase do app Base Jovem.
 * Pode rodar quantas vezes quiser: só acrescenta o que falta e atualiza as regras.
 * Se o banco estiver vazio, também coloca os dados iniciais (agenda, PGs, aviso).
 *
 * Uso (a senha NUNCA vai para o repositório):
 *   PB_URL=https://base.bylab21.com PB_EMAIL=... PB_PASSWORD=... node scripts/pocketbase-setup.mjs
 */
const { PB_URL, PB_EMAIL, PB_PASSWORD } = process.env;
if (!PB_URL || !PB_EMAIL || !PB_PASSWORD) {
  console.error("Defina PB_URL, PB_EMAIL e PB_PASSWORD.");
  process.exit(1);
}

let token = "";
async function api(method, path, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(PB_URL + path, {
      method,
      headers: { "content-type": "application/json", ...(token ? { Authorization: token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 503) {
      await new Promise((r) => setTimeout(r, 3000)); // instância acordando
      continue;
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err = new Error(`${method} ${path} -> ${res.status} ${text}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }
  throw new Error(`${method} ${path}: servidor não respondeu`);
}

// ------------------------------------------------------------ campos
const text = (name, o = {}) => ({ name, type: "text", max: 0, ...o });
const num = (name, o = {}) => ({ name, type: "number", onlyInt: true, ...o });
const bool = (name) => ({ name, type: "bool" });
const json = (name) => ({ name, type: "json", maxSize: 0 });
const date = (name) => ({ name, type: "date" });
const select = (name, values, o = {}) => ({ name, type: "select", maxSelect: 1, values, ...o });
const image = (name, maxSize = 5 * 1024 * 1024) => ({
  name, type: "file", maxSelect: 1, maxSize,
  mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], thumbs: ["400x0"],
});
const rel = (name, collection, o = {}) => ({ name, type: "relation", collection, maxSelect: 1, cascadeDelete: true, ...o });
const autodates = [
  { name: "created", type: "autodate", onCreate: true, onUpdate: false },
  { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
];

// ------------------------------------------------------------ regras
const AUTH = '@request.auth.id != ""';
const OWN = "user = @request.auth.id";
const OWN_CREATE = `${AUTH} && user = @request.auth.id`;

/** Definição das tabelas. `collection` nas relações é o nome; vira id na hora de criar. */
const COLLECTIONS = [
  {
    name: "pgs", rules: { list: "", view: "" },
    fields: [text("name", { required: true }), text("leader"), text("next"), text("nextPlace"), num("sort")],
  },
  {
    name: "posts",
    rules: { list: AUTH, view: AUTH, create: `${AUTH} && author = @request.auth.id`, update: "author = @request.auth.id", delete: "author = @request.auth.id" },
    fields: [
      rel("author", "users", { cascadeDelete: false }), text("authorName"), text("authorIni"), text("avatarColor"), text("pg"),
      select("tag", ["Aviso", "Testemunho", "Versículo", "Enquete", "Foto"], { required: true }),
      image("image"), text("bg"), text("overlay"), text("caption", { max: 2000 }), json("poll"), text("linkedTo"), text("audience"),
    ],
  },
  { name: "amens", rules: { list: AUTH, view: AUTH, create: OWN_CREATE, delete: OWN }, fields: [rel("post", "posts", { required: true }), rel("user", "users", { required: true })], unique: ["post", "user"] },
  { name: "comments", rules: { list: AUTH, view: AUTH, create: OWN_CREATE, delete: OWN }, fields: [rel("post", "posts", { required: true }), rel("user", "users", { required: true }), text("name"), text("text", { max: 1000, required: true })] },
  { name: "saves", rules: { list: OWN, view: OWN, create: OWN_CREATE, delete: OWN }, fields: [rel("post", "posts", { required: true }), rel("user", "users", { required: true })], unique: ["post", "user"] },
  { name: "post_votes", rules: { list: AUTH, view: AUTH, create: OWN_CREATE }, fields: [rel("post", "posts", { required: true }), rel("user", "users", { required: true }), num("option")], unique: ["post", "user"] },
  {
    name: "events", rules: { list: AUTH, view: AUTH },
    fields: [text("title", { required: true }), select("kind", ["sabado", "pg", "evento"]), text("kindLabel"), num("weekday"), text("time"), text("place"), text("color"), text("href"), num("sort")],
  },
  { name: "event_going", rules: { list: AUTH, view: AUTH, create: OWN_CREATE, delete: OWN }, fields: [rel("event", "events", { required: true }), rel("user", "users", { required: true })], unique: ["event", "user"] },
  {
    name: "answers",
    rules: { list: `${AUTH} && (shared = true || user = @request.auth.id)`, view: `${AUTH} && (shared = true || user = @request.auth.id)`, create: OWN_CREATE, update: OWN, delete: OWN },
    fields: [text("lesson"), text("day"), rel("user", "users", { required: true }), text("name"), text("ini"), text("color"), text("text", { max: 2000 }), bool("shared")],
    unique: ["lesson", "day", "user"],
  },
  {
    name: "prayers",
    rules: { list: AUTH, view: AUTH, create: `${AUTH} && (user = "" || user = @request.auth.id)`, update: `${AUTH} && user = @request.auth.id`, delete: `${AUTH} && user = @request.auth.id` },
    fields: [rel("user", "users"), text("name"), text("ini"), text("color"), text("pg"), text("text", { max: 1000, required: true }), bool("answered")],
  },
  { name: "prayer_praying", rules: { list: AUTH, view: AUTH, create: OWN_CREATE, delete: OWN }, fields: [rel("prayer", "prayers", { required: true }), rel("user", "users", { required: true })], unique: ["prayer", "user"] },
  { name: "pg_messages", rules: { list: AUTH, view: AUTH, create: OWN_CREATE }, fields: [rel("pg", "pgs", { required: true }), rel("user", "users", { required: true }), text("name"), text("color"), text("text", { max: 1000, required: true })] },
  { name: "pg_polls", rules: { list: AUTH, view: AUTH }, fields: [rel("pg", "pgs", { required: true }), text("question"), json("options")] },
  { name: "pg_poll_votes", rules: { list: AUTH, view: AUTH, create: OWN_CREATE, update: OWN, delete: OWN }, fields: [rel("poll", "pg_polls", { required: true }), rel("user", "users", { required: true }), num("option")], unique: ["poll", "user"] },
  {
    name: "live_moments",
    rules: { list: "", view: "", create: `${AUTH} && launchedBy = @request.auth.id`, update: AUTH },
    fields: [
      select("kind", ["enquete", "quiz", "pergunta", "aviso"], { required: true }), text("question", { max: 500 }), json("options"), num("correctIndex"),
      select("status", ["live", "ended"]), bool("pinTop"), bool("showResults"), rel("launchedBy", "users", { cascadeDelete: false }), date("endedAt"),
    ],
  },
  {
    name: "live_responses", rules: { list: "", view: "", create: OWN_CREATE },
    fields: [rel("moment", "live_moments", { required: true }), rel("user", "users", { required: true }), num("option"), text("word", { max: 24 }), bool("ack")],
    unique: ["moment", "user"],
  },
  {
    name: "notifications",
    rules: { list: `${AUTH} && (user = "" || user = @request.auth.id)`, view: `${AUTH} && (user = "" || user = @request.auth.id)`, create: AUTH },
    fields: [rel("user", "users"), text("who"), text("text", { max: 500 }), select("icon", ["agenda", "oracao", "amem", "licao", "aovivo"]), text("color"), text("href")],
  },
];

const USER_FIELDS = [
  text("username", { max: 40 }), text("pg"), text("bio", { max: 300 }), text("avatarColor"), image("cover"),
  num("lessonDays"), num("studyStreak"), num("saturdays"), num("prayers"), num("points"), num("invites"),
  text("lastCheckin"), bool("verseMemorized"), json("studyDone"), json("storiesSeen"), json("myStory"), json("readNotifs"), date("lastSeen"),
];

function toRule(r) {
  return r === undefined ? null : r;
}

async function upsert(def, ids) {
  const fields = def.fields.map((f) => (f.type === "relation" ? { ...f, collectionId: ids[f.collection], collection: undefined } : f));
  const body = {
    name: def.name,
    type: "base",
    listRule: toRule(def.rules.list),
    viewRule: toRule(def.rules.view),
    createRule: toRule(def.rules.create),
    updateRule: toRule(def.rules.update),
    deleteRule: toRule(def.rules.delete),
    indexes: def.unique ? [`CREATE UNIQUE INDEX idx_${def.name}_unique ON ${def.name} (${def.unique.join(", ")})`] : [],
  };
  let existing = null;
  try {
    existing = await api("GET", `/api/collections/${def.name}`);
  } catch (e) {
    if (e.status !== 404) throw e;
  }
  if (!existing) {
    const created = await api("POST", "/api/collections", { ...body, fields: [...fields, ...autodates] });
    console.log("criada:", def.name);
    return created.id;
  }
  const have = new Set(existing.fields.map((f) => f.name));
  const merged = [...existing.fields, ...fields.filter((f) => !have.has(f.name))];
  await api("PATCH", `/api/collections/${existing.id}`, { ...body, fields: merged });
  console.log("atualizada:", def.name);
  return existing.id;
}

async function seed() {
  const has = await api("GET", "/api/collections/events/records?perPage=1");
  if (has.totalItems > 0) {
    console.log("dados iniciais já existem, nada a semear");
    return;
  }
  const create = (c, rec) => api("POST", `/api/collections/${c}/records`, rec);
  const norte = await create("pgs", { name: "PG Norte", leader: "[NOME]", next: "Quarta, 20h", nextPlace: "na casa da Ju · tema: [TEMA]", sort: 1 });
  await create("pgs", { name: "PG Sul", leader: "[NOME]", next: "[DIA], [HORA]", nextPlace: "[LOCAL]", sort: 2 });
  await create("pgs", { name: "PG Leste", leader: "[NOME]", next: "[DIA], [HORA]", nextPlace: "[LOCAL]", sort: 3 });
  await create("pg_polls", { pg: norte.id, question: "Lanche de quarta: quem traz o quê?", options: ["Refri", "Salgado", "Bolo"] });
  const events = [
    { title: "Classe da Base Jovem", kind: "sabado", kindLabel: "Escola Sabatina", weekday: 6, time: "9h", place: "Comunidade 21 · [SALA DA BASE]", color: "#C8F169", href: "/sabado", sort: 1 },
    { title: "PG Norte", kind: "pg", kindLabel: "PG", weekday: 3, time: "20h", place: "Casa da Ju · [BAIRRO]", color: "#9FD4B0", href: "/pg", sort: 2 },
    { title: "Resenha + Futebol", kind: "evento", kindLabel: "Evento", weekday: 0, time: "16h", place: "[QUADRA]", color: "#E6C99A", href: "", sort: 3 },
    { title: "Recepção do sábado", kind: "sabado", kindLabel: "Pôr do sol", weekday: 5, time: "18h", place: "[LOCAL]", color: "#F2EAD9", href: "", sort: 4 },
  ];
  for (const e of events) await create("events", e);
  await create("posts", {
    authorName: "Base 21", authorIni: "B", avatarColor: "#C8F169", pg: "Oficial", tag: "Aviso", bg: "#1F3A2B",
    overlay: "SÁBADO É\nDIA DE BASE", caption: "Traz um amigo que ainda não conhece a Base. Tem lugar pra todo mundo.", audience: "Toda a Base",
  });
  await create("notifications", { who: "Base Jovem", text: "Escola Sabatina sábado às 9h. Te vejo lá?", icon: "agenda", color: "#C8F169", href: "/sabado" });
  console.log("dados iniciais criados");
}

const auth = await api("POST", "/api/collections/_superusers/auth-with-password", { identity: PB_EMAIL, password: PB_PASSWORD });
token = auth.token;

// users: acrescenta os campos do perfil e deixa os jovens verem os nomes uns dos outros.
const users = await api("GET", "/api/collections/users");
const haveUser = new Set(users.fields.map((f) => f.name));
await api("PATCH", `/api/collections/${users.id}`, {
  listRule: AUTH,
  viewRule: AUTH,
  fields: [...users.fields, ...USER_FIELDS.filter((f) => !haveUser.has(f.name))],
});
console.log("atualizada: users");

const ids = { users: users.id };
for (const def of COLLECTIONS) ids[def.name] = await upsert(def, ids);
await seed();
console.log("pronto");
