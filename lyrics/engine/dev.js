/**
 * Roda o motor e o servidor local sem o Electron (para testar no navegador).
 *   LYRICS_API=http://localhost:3001 LYRICS_APP=http://localhost:4173 node engine/dev.js
 * Abre: http://localhost:3021/operador?k=<chave mostrada abaixo>
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createEngine } from "./engine.js";
import { startLocalServer } from "./server.js";

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.LYRICS_DATA || join(here, "../.lyrics-data");
mkdirSync(dataDir, { recursive: true });
const secretsFile = join(dataDir, "secrets-dev.json");
let secretsObj = {};
try {
  secretsObj = JSON.parse(readFileSync(secretsFile, "utf8"));
} catch {
  /* primeira vez */
}
// Só no modo de teste: guarda em texto. O programa instalado usa o safeStorage do Electron.
const secrets = {
  get: (k) => secretsObj[k] ?? null,
  set: (k, v) => {
    secretsObj[k] = v;
    writeFileSync(secretsFile, JSON.stringify(secretsObj));
  },
};
const port = Number(process.env.LYRICS_PORT || 3021);
const engine = await createEngine({ dataDir, apiUrl: process.env.LYRICS_API ?? "https://api-base.bylab21.com", appUrl: process.env.LYRICS_APP ?? "https://base.bylab21.com", secrets, port });
const srv = await startLocalServer({ engine, rendererDir: join(here, "../app/renderer"), port });
console.log(`Operador: http://localhost:${srv.port}/operador?k=${srv.localKey}`);
console.log(`Telão:    http://localhost:${srv.port}/telao?k=${srv.localKey}`);
console.log(`Celular:  http://localhost:${srv.port}/r  (PIN operador ${engine.pins().op}, líder ${engine.pins().leader})`);
