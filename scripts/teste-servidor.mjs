/**
 * Teste de ponta a ponta do servidor: 3 aparelhos, Base Root completo,
 * Envelope de oração nas 3 fases e o tempo real (SSE).
 * O servidor precisa estar com DIRECTOR_PHONES=94900000000 (o telefone de teste da Diretoria).
 *   API=http://localhost:3001 node scripts/teste-servidor.mjs
 */
import { randomUUID } from "node:crypto";
const API = process.env.API || "http://localhost:3001";
const DIRECTOR = process.env.DIRECTOR || "94900000000";
const SENHA = "cafe com a galera no sabado";
const ok = (cond, msg) => {
  if (!cond) throw new Error("FALHOU: " + msg);
  console.log("ok -", msg);
};

function device(nickname, phone = "11999990000") {
  let id = "", token = "";
  const email = `teste.${randomUUID().slice(0, 8)}@exemplo.com`;
  const call = async (op, args = {}) => {
    const r = await fetch(`${API}/api/rpc/${op}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(id ? { "x-device-id": id, "x-device-key": token } : {}) },
      body: JSON.stringify(args),
    });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error), { status: r.status });
    return j.result;
  };
  const d = {
    nickname, email, call,
    get id() { return id; },
    get headers() { return { "x-device-id": id, "x-device-key": token }; },
    async register() {
      const r = await call("signup", { name: nickname, email, password: SENHA, phone, city: "Marabá", bairro: "Centro", religion: "adventista" });
      id = r.me.id; token = r.token;
      return r.me;
    },
  };
  return d;
}

const coord = device("Teste Diretor", DIRECTOR);
const ana = device("Teste Ana");
const bia = device("Teste Bia");
const caio = device("Teste Caio");
const meDir = await coord.register();
for (const d of [ana, bia, caio]) await d.register();
ok(meDir.perms.includes("limpeza") && meDir.tags.some((t) => t.name === "Diretoria"), "telefone da Diretoria ganhou a tag Diretoria");
ok(true, "4 contas criadas");

// contas: e-mail repetido, senha errada, login em outro aparelho
let dup = false;
try { await device("x").call("signup", { name: "Xavier", email: ana.email, password: SENHA, phone: "11988887777", city: "A", bairro: "B", religion: "visita" }); } catch (e) { dup = e.status === 409; }
ok(dup, "não deixa criar duas contas com o mesmo e-mail");
let wrong = false;
try { await device("x").call("login", { email: ana.email, password: "errada" }); } catch (e) { wrong = e.status === 401; }
ok(wrong, "senha errada é recusada");
const outro = await device("x").call("login", { email: ana.email, password: SENHA });
ok(outro.me.nickname === "Teste Ana" && outro.token, "login com e-mail e senha em outro aparelho");
let bad = false;
try { await device("x").call("signup", { name: "Y", email: "y@exemplo.com", password: "123", phone: "1", city: "", bairro: "", religion: "?" }); } catch (e) { bad = e.status === 400; }
ok(bad, "cadastro incompleto é recusado");

// tags e permissões
let semPerm = false;
try { await ana.call("liveLaunch", { kind: "aviso", question: "x" }); } catch (e) { semPerm = e.status === 403; }
ok(semPerm, "membro comum não lança momento ao vivo");
const tags = await coord.call("tagsList");
const prof = tags.find((t) => t.key === "professor");
const coordTag = tags.find((t) => t.key === "coordenador");
ok(tags.some((t) => t.key === "diretoria") && prof && coordTag, "tags padrão: Diretoria, Coordenador e Professor");
const members = await coord.call("members");
ok(members.length >= 4 && members.every((m) => m.email && m.phone && m.city), "painel de membros com e-mail, telefone e cidade");
let anaVe = false;
try { await ana.call("members"); } catch (e) { anaVe = e.status === 403; }
ok(anaVe, "membro comum não vê o painel de membros");
await coord.call("setMemberTags", { accountId: caio.id, tags: [prof.id] });
ok((await caio.call("me")).perms.includes("root"), "tag Professor deu acesso ao Base Root");
let caioAoVivo = false;
try { await caio.call("liveLaunch", { kind: "aviso", question: "x" }); } catch (e) { caioAoVivo = e.status === 403; }
ok(caioAoVivo, "Professor não lança momento ao vivo (a tag não permite)");
await coord.call("tagSave", { id: prof.id, name: "Professor", color: prof.color, perms: ["root", "grupos", "aoVivo"] });
await new Promise((r) => setTimeout(r, 5200)); // cache das tags
await caio.call("liveLaunch", { kind: "aviso", question: "Teste do Caio" });
ok(true, "editei a tag Professor (aoVivo): Caio passou a lançar momento");
await coord.call("setMemberTags", { accountId: caio.id, tags: [] });
await coord.call("tagSave", { id: prof.id, name: "Professor", color: prof.color, perms: ["root", "grupos"] });

// cargos (Fase 6)
let fraca = false;
try { await device("x").call("signup", { name: "Zeca", email: `zeca.${Date.now()}@exemplo.com`, password: "senha123", phone: "11977776666", city: "A", bairro: "B", religion: "visita" }); } catch (e) { fraca = e.status === 400 && /fraca/i.test(e.message); }
ok(fraca, "cadastro com senha fraca é recusado no servidor");
let anaCargo = false;
try { await ana.call("setCargo", { accountId: caio.id, cargo: "diretor" }); } catch (e) { anaCargo = e.status === 403; }
ok(anaCargo, "só o Diretor troca cargos");
await coord.call("setCargo", { accountId: caio.id, cargo: "professor" });
ok((await caio.call("me")).cargo === "professor", "Diretor tornou o Caio Professor");
ok((await coord.call("membersCargos")).find((m) => m.id === caio.id)?.cargo === "professor", "lista de cargos mostra o Caio como Professor");
let ultimo = false;
try { await coord.call("setCargo", { accountId: meDir.id, cargo: "jovem" }); } catch (e) { ultimo = e.status === 409; }
ok(ultimo, "Diretor da configuração (ou o último) não perde o cargo");
await coord.call("setCargo", { accountId: caio.id, cargo: "jovem" });
ok((await caio.call("me")).cargo === "jovem", "Caio voltou a Jovem");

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
// O pedido só chega no fim da animação do telão (revealAt = sorteio + 8 s).
const cedo = await ana.call("live");
ok(cedo.prayer.draw === null && cedo.prayer.revealAt - cedo.prayer.drawnAt === 8000, "pedido sorteado só chega na hora do OLHA SEU CELULAR");
await new Promise((r) => setTimeout(r, Math.max(0, cedo.prayer.revealAt - Date.now()) + 300));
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

// grupos
let biaCria = false;
try { await bia.call("groupSave", { name: "Grupo da Bia", members: [] }); } catch (e) { biaCria = e.status === 403; }
ok(biaCria, "membro comum não cria grupo");
const dir = await coord.call("memberDirectory");
ok(dir.some((p) => p.name === "Teste Ana") && !("email" in dir[0]), "lista de membros para montar grupo (sem e-mail)");
const { id: gid2 } = await coord.call("groupSave", { name: "Teste Professores", members: [ana.id] });
ok((await ana.call("groupsMine")).some((g) => g.id === gid2), "Ana está no grupo criado");
ok(!(await bia.call("groupsMine")).some((g) => g.id === gid2), "Bia não vê o grupo (não é membro)");
let biaLe = false;
try { await bia.call("group", { id: gid2 }); } catch (e) { biaLe = e.status === 404; }
ok(biaLe, "Bia não consegue ler as mensagens do grupo");
await ana.call("groupSend", { id: gid2, text: "Oi, grupo!" });
const g2 = await coord.call("group", { id: gid2 });
ok(g2.messages.some((m) => m.text === "Oi, grupo!" && m.name === "Teste Ana"), "mensagem chegou para o grupo");
let anaEdita = false;
try { await ana.call("groupSave", { id: gid2, name: "x", members: [] }); } catch (e) { anaEdita = e.status === 403; }
ok(anaEdita, "membro do grupo sem permissão não edita o grupo");
await coord.call("groupSave", { id: gid2, name: "Teste Professores", members: [ana.id, bia.id] });
ok((await bia.call("groupsMine")).some((g) => g.id === gid2), "Bia foi adicionada e passou a ver o grupo");

// check-in por QR Code
const LOCAL = { lat: -5.3686, lng: -49.1179 }; // ponto de teste
const agora = Date.now();
let semPermCheckin = false;
try { await bia.call("checkinCodeSave", { name: "x", points: 50, ...LOCAL, radius: 150, startsAt: agora, endsAt: agora + 3600_000 }); } catch (e) { semPermCheckin = e.status === 403; }
ok(semPermCheckin, "membro comum não cria QR de check-in");
const { id: qid } = await coord.call("checkinCodeSave", {
  name: "Teste Escola Sabatina", points: 50, ...LOCAL, radius: 150, startsAt: agora - 60_000, endsAt: agora + 3600_000,
  lateAfter: agora - 30_000, latePoints: 25, oncePerPerson: true, rotate: true,
});
const tk = await coord.call("checkinToken", { codeId: qid });
ok(/^base21:checkin:[a-z0-9]{15}:\d+:[0-9a-f]{16}$/.test(tk.token), "QR com código assinado e janela de 30 s");
const partesQR = tk.token.split(":");
ok(partesQR.length === 5 && partesQR[2] === qid && !partesQR.includes("50") && !tk.token.includes("-5.36"), "o QR só tem id, janela e assinatura (sem pontos nem local)");
let anaToken = false;
try { await ana.call("checkinToken", { codeId: qid }); } catch (e) { anaToken = e.status === 403; }
ok(anaToken, "membro comum não consegue gerar o QR");
const r1 = await ana.call("checkinDo", { token: tk.token, lat: LOCAL.lat + 0.0005, lng: LOCAL.lng, accuracy: 20 });
ok(r1.result === "ok" && r1.points === 25 && r1.late, `check-in no local (atrasado): +${r1.points} (pontos de atraso)`);
const r2 = await ana.call("checkinDo", { token: tk.token, lat: LOCAL.lat, lng: LOCAL.lng, accuracy: 20 });
ok(r2.result === "repetido", "ler de novo dá repetido");
const r3 = await bia.call("checkinDo", { token: tk.token, lat: LOCAL.lat + 0.02, lng: LOCAL.lng, accuracy: 20 });
ok(r3.result === "longe" && r3.distance > 2000 && r3.distance < 2500, `longe do local: ${r3.distance} m`);
const r4 = await bia.call("checkinDo", { token: tk.token, lat: LOCAL.lat, lng: LOCAL.lng, accuracy: 400 });
ok(r4.result === "impreciso", "GPS impreciso pede para tentar de novo (não recusa)");
const falso = tk.token.slice(0, -4) + (tk.token.endsWith("0000") ? "1111" : "0000");
const r5 = await bia.call("checkinDo", { token: falso, lat: LOCAL.lat, lng: LOCAL.lng, accuracy: 20 });
ok(r5.result === "qr_expirado", "QR adulterado é recusado");
const parts = tk.token.split(":");
const velho = [...parts.slice(0, 3), String(Number(parts[3]) - 3), parts[4]].join(":");
const r6 = await bia.call("checkinDo", { token: velho, lat: LOCAL.lat, lng: LOCAL.lng, accuracy: 20 });
ok(r6.result === "qr_expirado", "foto do QR com mais de 60 s dá QR expirado");
const fixo = await coord.call("checkinToken", { codeId: qid, fixed: true });
const r7 = await bia.call("checkinDo", { token: fixo.token, lat: LOCAL.lat, lng: LOCAL.lng, accuracy: 20 });
ok(r7.result === "qr_expirado", "QR fixo não vale quando o QR é dos que mudam");
const r8 = await bia.call("checkinDo", { token: tk.token, lat: LOCAL.lat, lng: LOCAL.lng, accuracy: 60 });
ok(r8.result === "ok", "Bia no local: ok");
const { id: qFut } = await coord.call("checkinCodeSave", { name: "Teste futuro", points: 10, ...LOCAL, radius: 100, startsAt: agora + 3600_000, endsAt: agora + 7200_000, rotate: false });
const tkF = await coord.call("checkinToken", { codeId: qFut });
const r9 = await ana.call("checkinDo", { token: tkF.token, lat: LOCAL.lat, lng: LOCAL.lng, accuracy: 20 });
ok(r9.result === "fora_do_horario" && tkF.token.split(":")[3] === "F", "fora do horário (e o QR de imprimir é fixo)");
const rep = await coord.call("checkinReport", { codeId: qid });
ok(rep.okCount === 2 && rep.attempts.some((a) => a.result === "longe") && rep.attempts.some((a) => a.result === "repetido"), "relatório mostra check-ins e tentativas recusadas");
const lista = await coord.call("checkinCodes");
ok(lista.find((c) => c.id === qid)?.status === "no_ar" && lista.find((c) => c.id === qFut)?.status === "agendado", "status calculado pelo horário (no ar / agendado)");

// pontos (livro único)
const pts = await ana.call("myPoints");
const fontes = new Set(pts.items.map((i) => i.source));
ok(fontes.has("checkin") && fontes.has("base_root"), `livro de pontos da Ana: check-in e Base Root (${pts.quarterTotal} no trimestre, ${pts.position}º lugar)`);
const lic = "TESTE";
await ana.call("patchMe", { set: { studyDone: ["sabado", "domingo", "segunda", "terca", "quarta", "quinta"].map((d) => `${lic}:${d}`) } });
await ana.call("patchMe", { set: { studyDone: ["sabado", "domingo", "segunda", "terca", "quarta", "quinta"].map((d) => `${lic}:${d}`) } });
const pts2 = await ana.call("myPoints");
ok(pts2.items.filter((i) => i.source === "licao").length === 1 && pts2.quarterTotal === pts.quarterTotal + 30, "lição completa: +30 uma vez só");

// senha nova (Diretoria)
const { password: nova } = await coord.call("resetPassword", { accountId: bia.id });
const relog = await device("x").call("login", { email: bia.email, password: nova });
ok(relog.me.nickname === "Teste Bia", "Diretoria gerou senha nova e a Bia entrou com ela");

// limpeza (só Diretoria, com palavra)
let anaLimpa = false;
try { await ana.call("cleanupChallenge"); } catch (e) { anaLimpa = e.status === 403; }
ok(anaLimpa, "só a Diretoria pode limpar");
const ch = await coord.call("cleanupChallenge");
let errada = false;
try { await coord.call("cleanupRun", { challengeId: ch.id, word: "ERRADA", categories: ["posts"] }); } catch (e) { errada = e.status === 400; }
ok(errada, `palavra errada não apaga (a certa era ${ch.word})`);
await ana.call("create", { col: "posts", data: { authorName: "Teste Ana", tag: "Testemunho", caption: "post de teste" } });
const res = await coord.call("cleanupRun", { challengeId: ch.id, word: ch.word.toLowerCase(), categories: ["posts", "agenda"] });
const feed = await ana.call("feed");
const agenda = await ana.call("agenda");
ok(res.posts >= 1 && feed.posts.length === 0, `limpeza apagou os posts (${res.posts})`);
ok(agenda.events.length === 1 && agenda.events[0].data.href === "/sabado", "limpeza da agenda mantém a Classe de sábado");

// ---------------------------------------------------------------- Base Lyrics
{
  const anon = device("anon");
  const key = randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "");
  const room = await anon.call("screenOpen", { key });
  let semPerm = false;
  try { await ana.call("lyricsSetup", { key, pinOp: "1234", pinLeader: "5678" }); } catch (e) { semPerm = e.status === 403; }
  ok(semPerm, "Lyrics: só a liderança liga o programa");
  const setup = await coord.call("lyricsSetup", { key, pinOp: "1234", pinLeader: "5678", name: "Classe teste" });
  ok(setup.code === room.code, "Lyrics: programa ligado na sala " + setup.code);
  const song = await coord.call("songSave", { title: "Música teste", parts: [{ tag: "VERSO 1", text: "linha 1" }, { tag: "REFRÃO", text: "linha 2" }] });
  const again = await coord.call("songSave", { id: song.id, title: "Música teste 2", parts: song.parts });
  ok(again.id === song.id && again.title === "Música teste 2", "Lyrics: salvar a mesma música duas vezes não duplica");
  const offId = "abcdefghij" + String(Date.now()).slice(-5);
  await coord.call("songSave", { id: offId, title: "Feita sem internet", parts: [{ tag: "", text: "x" }] });
  await coord.call("songSave", { id: offId, title: "Feita sem internet", parts: [{ tag: "", text: "x" }] });
  const lib = await coord.call("lyricsLibrary");
  ok(lib.songs.filter((x) => x.id === offId).length === 1 && lib.songs.some((x) => x.id === song.id), "Lyrics: fila offline com id idempotente");
  const order = await coord.call("lyricsOrderSave", { date: new Date().toISOString().slice(0, 10), title: "Classe", items: [{ id: "i1", kind: "musica", title: "Música", refId: song.id }] });
  ok((await coord.call("lyricsLibrary")).orders.some((o) => o.id === order.id), "Lyrics: ordem do sábado vai para o programa");
  let pinErr = 0;
  for (let i = 0; i < 5; i++) { try { await anon.call("lyricsJoin", { code: setup.code, pin: "0000" }); } catch (e) { if (e.status === 403) pinErr++; } }
  let limited = false;
  try { await anon.call("lyricsJoin", { code: setup.code, pin: "1234" }); } catch (e) { limited = e.status === 429; }
  ok(pinErr === 5 && limited, "Lyrics: no máximo 5 tentativas de PIN por minuto");
  const lead = await coord.call("lyricsJoin", { code: setup.code });
  ok(lead.role === "operador", "Lyrics: liderança entra como operador sem PIN");
  await anon.call("lyricsPush", { key, mirror: { kind: "lyrics", index: 0, songTitle: "Música teste" } });
  const v = await coord.call("lyricsView", { screenId: lead.screenId, token: lead.token });
  ok(v.online && v.mirror.songTitle === "Música teste", "Lyrics: celular vê o espelho do telão");
  await coord.call("lyricsCmd", { screenId: lead.screenId, token: lead.token, cmd: { type: "lyrics.next" } });
  let invalid = false;
  try { await coord.call("lyricsCmd", { screenId: lead.screenId, token: lead.token, cmd: { type: "apagar.tudo" } }); } catch (e) { invalid = e.status === 400; }
  ok(invalid, "Lyrics: comando fora do protocolo é recusado");
  const pulled = await anon.call("lyricsPull", { key });
  ok(pulled.length === 1 && pulled[0].cmd.type === "lyrics.next" && pulled[0].role === "operador", "Lyrics: programa busca o comando do celular");
  ok((await anon.call("lyricsPull", { key })).length === 0, "Lyrics: comando é entregue uma vez só");
  let badTok = false;
  try { await anon.call("lyricsCmd", { screenId: lead.screenId, token: "x".repeat(40), cmd: { type: "lyrics.next" } }); } catch (e) { badTok = e.status === 401; }
  ok(badTok, "Lyrics: token falso é recusado");
  await coord.call("songDelete", { id: offId });
  await coord.call("songDelete", { id: song.id });
  await coord.call("lyricsOrderDelete", { id: order.id });
}

// arquivo grande em pedaços (vídeo de fundo do Base Lyrics)
{
  const size = 9_000_123;
  const bytes = new Uint8Array(size);
  for (let i = 0; i < size; i++) bytes[i] = (i * 7) & 255;
  const st = await fetch(`${API}/api/files/big`, { method: "POST", headers: { "content-type": "application/json", ...coord.headers }, body: JSON.stringify({ mime: "video/mp4", size }) }).then((r) => r.json());
  const { id, chunk } = st.result;
  for (let n = 0, off = 0; off < size; n++, off += chunk) {
    const r = await fetch(`${API}/api/files/big/${id}/${n}`, { method: "PUT", headers: { "content-type": "application/octet-stream", ...coord.headers }, body: bytes.subarray(off, off + chunk) });
    if (!r.ok) throw new Error("pedaço " + n + ": " + r.status);
  }
  const all = new Uint8Array(await (await fetch(`${API}/api/files/${id}`)).arrayBuffer());
  ok(all.length === size && all[size - 1] === bytes[size - 1] && all[4_000_000] === bytes[4_000_000], "arquivo de 9 MB sobe em pedaços e volta inteiro");
  const part = await fetch(`${API}/api/files/${id}`, { headers: { range: "bytes=3999990-4000009" } });
  const pb = new Uint8Array(await part.arrayBuffer());
  ok(part.status === 206 && pb.length === 20 && pb[10] === bytes[4_000_000], "vídeo responde Range (pula sem baixar tudo)");
  const grande = await fetch(`${API}/api/files/big`, { method: "POST", headers: { "content-type": "application/json", ...coord.headers }, body: JSON.stringify({ mime: "video/mp4", size: 60 * 1024 * 1024 }) });
  ok(grande.status === 413, "vídeo acima de 50 MB é recusado");
  const outro = await fetch(`${API}/api/files/big/${id}/0`, { method: "PUT", headers: { "content-type": "application/octet-stream", ...ana.headers }, body: bytes.subarray(0, chunk) });
  ok(outro.status === 404, "só quem começou o envio manda os pedaços");
}
console.log("\nTUDO CERTO");
