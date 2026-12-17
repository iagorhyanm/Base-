/**
 * Motor do Base Lyrics no programa do notebook: o núcleo (shared/lyrics-engine.js)
 * com SQLite, a conta guardada pelo Electron (safeStorage) e os slides baixados para o disco.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, existsSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { networkInterfaces } from "node:os";
import { openDb } from "./db.js";
import { createEngineCore, EXAMPLE_SONG } from "../shared/lyrics-engine.js";

export { EXAMPLE_SONG };

export function lanAddress() {
  for (const list of Object.values(networkInterfaces())) {
    for (const n of list ?? []) if (n.family === "IPv4" && !n.internal) return n.address;
  }
  return "127.0.0.1";
}

export async function createEngine({ dataDir, apiUrl, appUrl, secrets, port = 3021, log = console.log }) {
  mkdirSync(join(dataDir, "media"), { recursive: true });
  let screenKey = secrets.get("screenKey");
  if (!screenKey) {
    screenKey = randomBytes(32).toString("hex");
    secrets.set("screenKey", screenKey);
  }

  /** Baixa as imagens de uma apresentação para dataDir/media/<id>/<n>.<ext> (servidas em /media). */
  async function prepareDeck(p, cloud) {
    const dir = join(dataDir, "media", p.id);
    mkdirSync(dir, { recursive: true });
    const have = new Set(readdirSync(dir));
    const slides = [];
    for (let i = 0; i < p.slides.length; i++) {
      const src = p.slides[i];
      const name = ["jpg", "png", "webp"].map((x) => `${i}.${x}`).find((n) => have.has(n));
      if (name) {
        slides.push(`/media/${p.id}/${name}`);
        continue;
      }
      try {
        let file;
        if (src.startsWith("data:")) {
          const m = /^data:image\/(png|jpeg|webp);base64,(.*)$/.exec(src);
          if (!m) continue;
          file = { ext: m[1] === "jpeg" ? "jpg" : m[1], body: Buffer.from(m[2], "base64") };
        } else {
          const d = await cloud.download(src);
          file = { ext: d.type.includes("png") ? "png" : d.type.includes("webp") ? "webp" : "jpg", body: Buffer.from(d.bytes) };
        }
        writeFileSync(join(dir, `${i}.${file.ext}`), file.body);
        slides.push(`/media/${p.id}/${i}.${file.ext}`);
      } catch (e) {
        log("slide não baixou:", e.message);
      }
    }
    return slides;
  }

  const db = openDb(join(dataDir, "lyrics.db"));
  const core = await createEngineCore({
    store: db,
    apiUrl,
    appUrl,
    secrets,
    screenKey,
    prepareDeck,
    lanUrl: `http://${lanAddress()}:${port}/r`,
    platform: "desktop",
    log,
  });
  return Object.assign(core, {
    dataDir,
    mediaPath: (p) => {
      const f = join(dataDir, "media", p);
      return f.startsWith(join(dataDir, "media")) && existsSync(f) ? f : null;
    },
  });
}
