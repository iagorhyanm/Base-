// Copia o protocolo e o motor (../shared) para dentro do programa: o instalador só leva a pasta lyrics/.
import { mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, "../shared"), { recursive: true });
for (const f of ["lyrics.js", "lyrics-cloud.js", "lyrics-engine.js"]) copyFileSync(join(here, "../../shared", f), join(here, "../shared", f));
console.log("shared/lyrics*.js copiados");
