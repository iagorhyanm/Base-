/**
 * Teste de ponta a ponta do servidor: 3 aparelhos, Base Root completo,
 * Envelope de oração nas 3 fases e o tempo real (SSE).
 *   API=http://localhost:3001 PIN=4321 node scripts/teste-servidor.mjs
 */
import { randomUUID } from "node:crypto";
const API = process.env.API || "http://localhost:3001";
const PIN = process.env.PIN || "2121";
const ok = (cond, msg) => {
  if (!cond) throw new Error("FALHOU: " + msg);
  console.log("ok -", msg);
};

function device(nickname, coord = false) {
  const id = randomUUID();
  const key = randomUUID() + randomUUID();
  const call = async (op, args = {}) => {
    const r = await fetch(`${API}/api/rpc/${op}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-device-id": id, "x-device-key": key, ...(coord ? { "x-coord-pin": PIN } : {}) },
      body: JSON.stringify(args),
    });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status });
    return j.result;
  };
  return { id, nickname, call, register: () => call("register", { id, key, nickname, pg: "PG Norte" }) };
}

const coord = device("Teste Coord", true);
const ana = device("Teste Ana");
const bia = device("Teste Bia");
const caio = device("Teste Caio");
for (const d of [coord, ana, bia, caio]) await d.register();
ok(true, "4 aparelhos registrados");

// tempo real: abre o stream e espera um aviso
const ac = new AbortController();
const v0 = (await ana.call("sync", { after: 0 })).version;
const streamGot = (async () => {
  const r = await fetch(`${API}/api/stream?after=${v0}`, { signal: ac.signal });
  const reader = r.body.getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return [];
    buf += new TextDecoder().decode(value);
    for (const m of buf.matchAll(/data: (.*)\n/g)) {
      const d = JSON.parse(m[1]);
      if (d.topics.includes("live_moments")) return d.topics;
    }
  }
})();

// sem PIN não lança
let denied = false;
try { await ana.call("liveLaunch", { kind: "aviso", question: "x" }); } catch (e) { denied = e.status === 403; }
ok(denied, "sem PIN o servidor recusa lançar momento");

// ---------- envelope de oração
const { id: mid } = await coord.call("liveLaunch", { kind: "oracao" });
const topics = await Promise.race([streamGot, new Promise((r) => setTimeout(() => r(null), 3000))]);
ok(topics && topics.includes("live_moments"), "tempo real avisou o lançamento em menos de 3 s");
ac.abort();
let emptyErr = "";
try { await ana.call("letterSend", { momentId: mid, text: "  " }); } catch (e) { emptyErr = e.message; }
ok(emptyErr === "Escreva seu pedido primeiro", "pedido vazio dá o erro certo");
await ana.call("letterSend", { momentId: mid, text: "Pedido da Ana", revealName: true });
await bia.call("letterSend", { momentId: mid, text: "Pedido da Bia", revealName: false });
await caio.call("letterSend", { momentId: mid, text: "Pedido inadequado", revealName: true });
const live1 = await coord.call("live");
ok(live1.prayer.letters === 3 && live1.prayer.list.every((l) => !("device" in l) && !("name" in l)), "coordenador vê 3 pedidos sem nome");
await coord.call("letterHide", { id: live1.prayer.list.find((l) => l.text === "Pedido inadequado").id, hidden: true });
await coord.call("prayerPhase", { momentId: mid, phase: "sorteio" });
const la = await ana.call("live"), lb = await bia.call("live"), lc = await caio.call("live");
ok(la.prayer.draw.text === "Pedido da Bia" && lb.prayer.draw.text === "Pedido da Ana", "Ana e Bia trocaram (ninguém recebe o próprio)");
ok(lc.prayer.draw === null && lc.prayer.sent, "pedido ocultado fica fora do sorteio");
ok(la.prayer.draw.author === null, "o nome não aparece antes da revelação");
let early = false;
try { await ana.call("scratch", { drawId: la.prayer.draw.id }); } catch (e) { early = e.status === 409; }
ok(early, "não dá para raspar antes da revelação");
await coord.call("prayerPhase", { momentId: mid, phase: "revelacao" });
await ana.call("scratch", { drawId: la.prayer.draw.id });
await bia.call("scratch", { drawId: lb.prayer.draw.id });
const pa = await ana.call("prayers"), pb = await bia.call("prayers");
ok(pa.draws[0].anonymous === true && pa.draws[0].author === null, "Bia escolheu anonimato: Ana vê a mensagem de anônimo");
ok(pb.draws[0].author?.nickname === "Teste Ana", "Bia raspou e descobriu a Ana");
ok((await coord.call("live")).prayer.scratched === 2, "painel: 2 de 2 descobriram");

// ---------- base root
const quiz = await coord.call("create", {
  col: "root_quizzes",
  data: { title: "Teste Quiz", questions: [
    { id: "q1", type: "quiz", text: "Q1", options: ["A", "B", "C", "D"], correct: [1], timeLimit: 10, pointsMode: "normal" },
    { id: "q2", type: "vf", text: "Q2", options: ["Verdadeiro", "Falso"], correct: [0], timeLimit: 10, pointsMode: "dobro" },
  ] },
});
const { id: gid, code } = await coord.call("rootStart", { quizId: quiz.id });
ok(/^\d{4}$/.test(code), "jogo criado com código de 4 dígitos");
ok((await caio.call("rootGameByCode", { code })).id === gid, "entrar pelo código encontra o jogo");
await ana.call("rootJoin", { gameId: gid, nickname: "Ana" });
await bia.call("rootJoin", { gameId: gid, nickname: "Bia" });
// caio só assiste
let g = await coord.call("rootAdvance", { gameId: gid });
ok(g.status === "question" && g.question.correct === undefined, "pergunta 1 no ar, sem revelar a resposta");
let watcher = false;
try { await caio.call("rootAnswer", { gameId: gid, choice: 1 }); } catch (e) { watcher = e.status === 403; }
ok(watcher, "quem só assiste não responde");
await new Promise((r) => setTimeout(r, 300));
await ana.call("rootAnswer", { gameId: gid, choice: 1 });
await bia.call("rootAnswer", { gameId: gid, choice: 0 });
g = await coord.call("rootGame", { id: gid });
ok(g.status === "result", "todos responderam: a pergunta fechou sozinha");
ok(g.counts[1] === 1 && g.counts[0] === 1 && g.rightCount === 1 && g.fastest.nickname === "Ana", "resultado: 1 acertou, mais rápida foi a Ana");
const anaScore1 = g.players.find((p) => p.nickname === "Ana").score;
ok(anaScore1 > 900 && anaScore1 <= 1000, `Ana fez ${anaScore1} pontos (rápida, perto de 1000)`);
g = await coord.call("rootAdvance", { gameId: gid }); // placar
g = await coord.call("rootAdvance", { gameId: gid }); // pergunta 2
ok(g.status === "question" && g.index === 1, "pergunta 2 no ar");
await ana.call("rootAnswer", { gameId: gid, choice: 0 });
let twice = false;
try { await ana.call("rootAnswer", { gameId: gid, choice: 1 }); } catch (e) { twice = e.status === 409; }
ok(twice, "resposta travada: não dá para responder duas vezes");
// bia não responde: espera o tempo acabar (10 s)
console.log("  esperando o tempo da pergunta 2 acabar...");
await new Promise((r) => setTimeout(r, 10_800));
let late = false;
try { await bia.call("rootAnswer", { gameId: gid, choice: 0 }); } catch (e) { late = e.message === "Tempo esgotado"; }
ok(late, "fora do tempo: Tempo esgotado");
g = await ana.call("rootGame", { id: gid });
ok(g.status === "result", "o tempo acabou e a pergunta fechou (pelo relógio do servidor)");
const ana2 = g.players.find((p) => p.nickname === "Ana");
ok(ana2.streak === 2 && ana2.score - anaScore1 >= 1100, `sequência 2 e bônus: Ana fez ${ana2.score - anaScore1} na dobro`);
ok(g.players.find((p) => p.nickname === "Bia").streak === 0, "Bia sem resposta: sequência zerada");
g = await coord.call("rootAdvance", { gameId: gid }); // placar
g = await coord.call("rootAdvance", { gameId: gid }); // pódio
ok(g.status === "podium" && g.players[0].nickname === "Ana", "pódio: Ana em 1º");
const meAna = await ana.call("me");
ok(meAna.profile.rootPodiums === 1, "conquista Pódio do Base Root registrada");
await coord.call("liveEnd", { id: mid });
console.log("\nTUDO CERTO");
