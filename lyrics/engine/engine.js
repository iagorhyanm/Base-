/**
 * Motor do Base Lyrics no programa do notebook: o núcleo (shared/lyrics-engine.js)
 * com SQLite, a conta guardada pelo Electron (safeStorage) e os slides baixados para o disco.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, existsSync, writeFileSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { networkInterfaces } from "node:os";
import { openDb } from "./db.js";
import { createEngineCore, EXAMPLE_SONG, newId } from "../shared/lyrics-engine.js";

export { EXAMPLE_SONG };

export function lanAddress() {
  for (const list of Object.values(networkInterfaces())) {
    for (const n of list ?? []) if (n.family === "IPv4" && !n.internal) return n.address;
  }
  return "127.0.0.1";
}

export async function createEngine({ dataDir, apiUrl, appUrl, secrets, port = 3021, log = console.log }) {
  mkdirSync(join(dataDir, "media", "videos"), { recursive: true });
  const videosDir = join(dataDir, "media", "videos");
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

  /** Vídeo do fundo: fica no disco (toca sem internet). Da nuvem, baixa uma vez só. */
  async function prepareVideo(url, cloud) {
    if (url.startsWith("local:")) {
      const f = url.slice(6);
      if (!existsSync(join(videosDir, f))) throw new Error("O vídeo não está mais neste computador.");
      return `/media/videos/${f}`;
    }
    const id = url.split("/").pop();
    const have = readdirSync(videosDir).find((n) => n.startsWith(`${id}.`));
    if (have) return `/media/videos/${have}`;
    const d = await cloud.download(url);
    const name = `${id}.${d.type.includes("webm") ? "webm" : "mp4"}`;
    writeFileSync(join(videosDir, `${name}.part`), Buffer.from(d.bytes));
    renameSync(join(videosDir, `${name}.part`), join(videosDir, name));
    return `/media/videos/${name}`;
  }

  const db = openDb(join(dataDir, "lyrics.db"));
  const core = await createEngineCore({
    store: db,
    apiUrl,
    appUrl,
    secrets,
    screenKey,
    prepareDeck,
    prepareVideo,
    lanUrl: `http://${lanAddress()}:${port}/r`,
    platform: "desktop",
    log,
  });
  /** "+ vídeo" no operador: guarda no disco, sobe para a nuvem (se der) e já põe no telão. */
  async function importVideo(bytes, mime) {
    const ext = mime === "video/webm" ? "webm" : "mp4";
    const tmp = `${newId()}.${ext}`;
    writeFileSync(join(videosDir, tmp), bytes);
    let url = `local:${tmp}`;
    const cloudUrl = await core.actions.uploadVideo({ bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length), mime });
    if (cloudUrl) {
      renameSync(join(videosDir, tmp), join(videosDir, `${cloudUrl.split("/").pop()}.${ext}`));
      url = cloudUrl;
    }
    const r = await core.apply({ type: "screen.video", url }, { role: "local" });
    if (!r.ok) throw new Error(r.error);
    return { url, cloud: !!cloudUrl };
  }

  return Object.assign(core, {
    importVideo,
    dataDir,
    mediaPath: (p) => {
      const f = join(dataDir, "media", p);
      return f.startsWith(join(dataDir, "media")) && existsSync(f) ? f : null;
    },
  });
}
