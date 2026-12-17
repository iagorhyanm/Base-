// Testes do protocolo do Base Lyrics (shared/lyrics.js). Rode: node --test scripts/teste-lyrics.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { splitLyrics, joinLyrics, reduce, freshLiveState, parseCommand, canRun, keyToCommand, partColor, nextRootPhase, liveSummary, songSchema, orderSchema } from "../shared/lyrics.js";

const song = { id: "s1", title: "Firmes na Base", parts: [{ tag: "VERSO 1", text: "a" }, { tag: "REFRÃO", text: "b" }, { tag: "FINAL", text: "c" }] };
const lib = {
  songs: { s1: song },
  decks: { d1: { id: "d1", title: "Lição", count: 3 } },
  orders: { o1: { id: "o1", title: "Classe", items: [{ id: "i1", kind: "musica", title: "Firmes", refId: "s1" }, { id: "i2", kind: "slides", title: "Lição", refId: "d1" }, { id: "i3", kind: "aviso", title: "Aviso", text: "Lanche depois!" }, { id: "i4", kind: "root", title: "Quiz", refId: "q1" }] } },
};

test("divide a letra em telas por linha em branco e marca as partes", () => {
  const p = splitLyrics("Linha 1\nLinha 2\n\nRefrão aqui\nRefrão 2\n\n\nOutro verso\n\nRefrão aqui\nRefrão 2\n\n[Ponte]\nAbre o livro");
  assert.deepEqual(p.map((x) => x.tag), ["VERSO 1", "REFRÃO", "VERSO 2", "REFRÃO", "PONTE"]);
  assert.equal(p[0].text, "Linha 1\nLinha 2");
  assert.equal(p[4].text, "Abre o livro");
  assert.equal(splitLyrics("").length, 0);
  assert.equal(splitLyrics("a\r\n\r\nb").length, 2);
  // Cabeçalho volta igual ao juntar e dividir de novo.
  assert.deepEqual(splitLyrics(joinLyrics(p)), p);
});

test("cores das partes", () => {
  assert.equal(partColor("VERSO 2"), "#5BC0EB");
  assert.equal(partColor("Refrão"), "#C6F432");
  assert.equal(partColor("PONTE"), "#B69CFF");
  assert.equal(partColor("FINAL"), "#FF7A59");
  assert.equal(partColor("??"), "#F5F0E6");
});

test("valida comandos com zod", () => {
  assert.equal(parseCommand({ type: "lyrics.next" }).ok, true);
  assert.equal(parseCommand({ type: "lyrics.go", songId: "s1", index: 2 }).ok, true);
  assert.equal(parseCommand({ type: "lyrics.go", songId: "s1", index: -1 }).ok, false);
  assert.equal(parseCommand({ type: "screen.fontSize", size: 9 }).ok, false);
  assert.equal(parseCommand({ type: "root.phase", phase: "placar" }).ok, true);
  assert.equal(parseCommand({ type: "rm -rf" }).ok, false);
  assert.equal(parseCommand(null).ok, false);
});

test("papéis: líder só passa telas e solta quiz e enquete", () => {
  assert.equal(canRun("lider", "lyrics.next"), true);
  assert.equal(canRun("lider", "root.phase"), true);
  assert.equal(canRun("lider", "poll.show"), true);
  assert.equal(canRun("lider", "screen.bg"), false);
  assert.equal(canRun("lider", "screen.mode"), false);
  assert.equal(canRun("operador", "screen.bg"), true);
  assert.equal(canRun("visita", "lyrics.next"), false);
});

test("passa as telas da música sem sair dos limites", () => {
  let s = freshLiveState();
  ({ state: s } = reduce(s, { type: "lyrics.go", songId: "s1", index: 0 }, lib));
  assert.equal(s.screen, "text");
  ({ state: s } = reduce(s, { type: "lyrics.next" }, lib));
  ({ state: s } = reduce(s, { type: "lyrics.next" }, lib));
  ({ state: s } = reduce(s, { type: "lyrics.next" }, lib));
  assert.equal(s.index, 2);
  ({ state: s } = reduce(s, { type: "lyrics.prev" }, lib));
  assert.equal(s.index, 1);
  const r = reduce(s, { type: "lyrics.go", songId: "nao-existe", index: 0 }, lib);
  assert.ok(r.error);
  assert.equal(r.state, s);
  assert.ok(s.rev > 0);
});

test("tela preta, logo e limpar alternam; próxima volta pro texto sem pular", () => {
  let s = reduce(freshLiveState(), { type: "lyrics.go", songId: "s1", index: 1 }, lib).state;
  s = reduce(s, { type: "screen.mode", mode: "black" }, lib).state;
  assert.equal(s.screen, "black");
  s = reduce(s, { type: "screen.mode", mode: "black" }, lib).state;
  assert.equal(s.screen, "text");
  s = reduce(s, { type: "screen.mode", mode: "clear" }, lib).state;
  s = reduce(s, { type: "lyrics.next" }, lib).state;
  assert.equal(s.screen, "text");
  assert.equal(s.index, 1);
  s = reduce(s, { type: "screen.bg", id: "noite" }, lib).state;
  assert.equal(s.bg, "noite");
  assert.ok(reduce(s, { type: "screen.bg", id: "rosa" }, lib).error);
  s = reduce(s, { type: "screen.fontSize", size: 5 }, lib).state;
  assert.equal(s.fontSize, 5);
});

test("slides e ordem do sábado", () => {
  let s = reduce(freshLiveState(), { type: "slides.go", deckId: "d1", index: 9 }, lib).state;
  assert.equal(s.slide, 2);
  s = reduce(s, { type: "lyrics.prev" }, lib).state;
  assert.equal(s.slide, 1);
  s = reduce(s, { type: "order.goto", itemId: "i1" }, lib).state;
  assert.equal(s.kind, "lyrics");
  assert.equal(s.songId, "s1");
  assert.equal(s.orderItemId, "i1");
  s = reduce(s, { type: "order.goto", itemId: "i3" }, lib).state;
  assert.equal(s.kind, "aviso");
  assert.equal(s.aviso, "Lanche depois!");
  const q = reduce(s, { type: "order.goto", itemId: "i4" }, lib);
  assert.equal(q.state.kind, "aviso"); // Base Root: só marca o item
  assert.equal(q.state.orderItemId, "i4");
  assert.equal(q.effects.length, 0);
});

test("comandos da nuvem viram efeitos", () => {
  const s = freshLiveState();
  assert.deepEqual(reduce(s, { type: "root.open", quizId: "q1" }, lib).effects, [{ cloud: "start_quiz", quizId: "q1" }]);
  assert.equal(reduce(s, { type: "root.open", quizId: "q1" }, lib).state.kind, "root");
  assert.deepEqual(reduce(s, { type: "envelope.next" }, lib).effects, [{ cloud: "next" }]);
  assert.equal(reduce(s, { type: "checkin.show" }, lib).state.kind, "checkin");
  const back = reduce({ ...s, kind: "root" }, { type: "cloud.back" }, lib).state;
  assert.equal(back.kind, "lyrics");
});

test("atalhos de teclado", () => {
  const s = reduce(freshLiveState(), { type: "lyrics.go", songId: "s1", index: 0 }, lib).state;
  assert.deepEqual(keyToCommand("ArrowRight", s, lib), { type: "lyrics.next" });
  assert.deepEqual(keyToCommand("3", s, lib), { type: "lyrics.go", songId: "s1", index: 2 });
  assert.deepEqual(keyToCommand("b", s, lib), { type: "screen.mode", mode: "black" });
  assert.deepEqual(keyToCommand("Escape", s, lib), { type: "screen.mode", mode: "clear" });
  assert.equal(keyToCommand("x", s, lib), null);
});

test("fases do Base Root", () => {
  assert.equal(nextRootPhase("lobby", false), "pergunta");
  assert.equal(nextRootPhase("placar", false), "pergunta");
  assert.equal(nextRootPhase("placar", true), "podio");
  assert.equal(nextRootPhase("podio", true), "fim");
});

test("resumo para os celulares", () => {
  const s = reduce(freshLiveState(), { type: "lyrics.go", songId: "s1", index: 0 }, lib).state;
  const sum = liveSummary(s, lib);
  assert.equal(sum.current.text, "a");
  assert.equal(sum.next.text, "b");
  assert.equal(sum.songTitle, "Firmes na Base");
});

test("formato de música e da ordem", () => {
  assert.equal(songSchema.safeParse({ title: "X", parts: [{ tag: "VERSO", text: "a" }] }).success, true);
  assert.equal(songSchema.safeParse({ title: "", parts: [] }).success, false);
  assert.equal(songSchema.safeParse({ id: "../etc", title: "X", parts: [{ tag: "", text: "a" }] }).success, false);
  assert.equal(orderSchema.safeParse({ date: "2026-12-19", title: "Classe", items: [{ id: "a", kind: "musica", title: "M" }] }).success, true);
  assert.equal(orderSchema.safeParse({ date: "amanhã", title: "Classe", items: [] }).success, false);
});

test("fundo: vídeo gerado, vídeo da liderança e escurecer", () => {
  const s0 = freshLiveState();
  assert.equal(s0.dim, 40);
  assert.equal(reduce(s0, { type: "screen.bg", id: "ondas" }, lib).state.bg, "ondas");
  assert.match(reduce(s0, { type: "screen.bg", id: "video" }, lib).error, /vídeo/);
  assert.equal(reduce(s0, { type: "screen.bg", id: "lime" }, lib).error, "Fundo inválido.");
  const v = reduce(s0, { type: "screen.video", url: "/api/files/abcdefghij12345" }, lib).state;
  assert.equal(v.bg, "video");
  assert.equal(v.videoUrl, "/api/files/abcdefghij12345");
  assert.equal(reduce(v, { type: "screen.dim", level: 80 }, lib).state.dim, 80);
  assert.equal(parseCommand({ type: "screen.dim", level: 50 }).ok, false);
  assert.equal(parseCommand({ type: "screen.video", url: "https://x.com/a.mp4" }).ok, false);
  assert.equal(parseCommand({ type: "screen.video", url: "local:abcdefghij12345.webm" }).ok, true);
  assert.equal(canRun("lider", "screen.dim"), false);
  assert.equal(canRun("lider", "root.end"), true);
});
