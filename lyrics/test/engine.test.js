// Motor + servidor local sem internet. Rode: npm test (na pasta lyrics).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import WebSocket from "ws";
import { createEngine } from "../engine/engine.js";
import { startLocalServer } from "../engine/server.js";

const memSecrets = () => {
  const m = {};
  return { get: (k) => m[k] ?? null, set: (k, v) => (m[k] = v) };
};

test("sem internet: letras, teclado, música nova na fila e controle pelo Wi-Fi com PIN", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "lyrics-"));
  const engine = await createEngine({ dataDir, apiUrl: "", appUrl: "", secrets: memSecrets(), port: 0, log: () => {} });
  const srv = await startLocalServer({ engine, rendererDir: join(dataDir, "nada"), port: 3099, host: "127.0.0.1", log: () => {} });
  try {
    assert.ok(engine.lib.songs.firmesnabase001, "música de exemplo");
    assert.equal((await engine.apply({ type: "lyrics.go", songId: "firmesnabase001", index: 2 })).ok, true);
    assert.equal(engine.state.index, 2);
    assert.equal((await engine.apply({ type: "root.open", quizId: "x" })).ok, false, "Base Root precisa da nuvem");
    assert.equal((await engine.apply({ type: "screen.bg", id: "noite" }, { role: "lider" })).ok, false, "líder não troca fundo");
    const s = await engine.actions.songSave({ title: "Nova", text: "a\n\nb" });
    assert.equal(engine.lib.songs[s.id].parts.length, 2);
    assert.equal(engine.status().outbox, 2, "exemplo + música nova esperando a internet");

    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws`);
    const msgs = [];
    ws.on("message", (b) => msgs.push(JSON.parse(String(b))));
    await new Promise((r) => ws.on("open", r));
    const wait = (pred) => new Promise((res, rej) => {
      const t0 = Date.now();
      const tick = () => { const m = msgs.find(pred); if (m) return res(m); if (Date.now() - t0 > 3000) return rej(new Error("sem resposta")); setTimeout(tick, 20); };
      tick();
    });
    for (let i = 0; i < 5; i++) ws.send(JSON.stringify({ type: "hello", pin: "0000" }));
    ws.send(JSON.stringify({ type: "hello", pin: engine.pins().leader }));
    await wait((m) => m.type === "hello" && /Muitas tentativas/.test(m.error ?? ""));
    assert.ok(!msgs.some((m) => m.type === "hello" && m.ok), "PIN certo bloqueado depois de 5 erros");
    ws.close();

    const ws2 = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?k=${srv.localKey}`);
    const m2 = [];
    ws2.on("message", (b) => m2.push(JSON.parse(String(b))));
    await new Promise((r) => ws2.on("open", r));
    ws2.send(JSON.stringify({ type: "cmd", cmd: { type: "lyrics.next" }, reqId: 1 }));
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(m2.some((m) => m.type === "ack" && m.ok), "janela local manda comando sem PIN");
    assert.equal(engine.state.index, 3);
    assert.ok(m2.some((m) => m.type === "snapshot" && m.status.pins), "janela local recebe tudo");
    ws2.close();
  } finally {
    await srv.close();
    engine.stop();
  }
});
