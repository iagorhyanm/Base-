// Copia o protocolo (../shared/lyrics.js) para dentro do programa: o instalador só leva a pasta lyrics/.
import { mkdirSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, "../shared"), { recursive: true });
copyFileSync(join(here, "../../shared/lyrics.js"), join(here, "../shared/lyrics.js"));
console.log("shared/lyrics.js copiado");
