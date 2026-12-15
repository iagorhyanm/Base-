/**
 * BASE LYRICS — programa do notebook da igreja (Electron).
 *
 * Abre duas janelas: a do operador (na tela do notebook) e a do telão (no projetor,
 * sem moldura e sem cursor). O motor (engine/) guarda tudo no SQLite e roda o
 * servidor local na porta 3021 para os celulares no Wi-Fi da igreja. Sem internet,
 * letras, slides baixados e o controle pelo Wi-Fi continuam funcionando.
 *
 * Variáveis opcionais (para testes): LYRICS_API, LYRICS_APP, LYRICS_PORT.
 */
import { app, BrowserWindow, ipcMain, safeStorage, screen, powerSaveBlocker, Menu, dialog } from "electron";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import updaterPkg from "electron-updater";
import { createEngine } from "../engine/engine.js";
import { startLocalServer } from "../engine/server.js";

const here = dirname(fileURLToPath(import.meta.url));
const API = process.env.LYRICS_API || "https://api-base.bylab21.com";
const APP = process.env.LYRICS_APP || "https://base.bylab21.com";
process.env.BASE_LYRICS_VERSION = app.getVersion();

if (!app.requestSingleInstanceLock()) app.quit();

/** Segredos (sessão da conta e chave da sala) cifrados com o safeStorage do sistema. */
function createSecrets(dir) {
  const file = join(dir, "secrets.json");
  let raw = {};
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    /* primeira vez */
  }
  const enc = () => safeStorage.isEncryptionAvailable();
  return {
    get(k) {
      const v = raw[k];
      if (v == null) return null;
      try {
        return JSON.parse(v.e ? safeStorage.decryptString(Buffer.from(v.e, "base64")) : v.p);
      } catch {
        return null;
      }
    },
    set(k, value) {
      const s = JSON.stringify(value);
      raw[k] = enc() ? { e: safeStorage.encryptString(s).toString("base64") } : { p: s };
      writeFileSync(file, JSON.stringify(raw), { mode: 0o600 });
    },
  };
}

function settingsStore(dir) {
  const file = join(dir, "settings.json");
  let s = {};
  try {
    s = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    /* primeira vez */
  }
  return { get: (k) => s[k], set: (k, v) => { s[k] = v; writeFileSync(file, JSON.stringify(s)); } };
}

let operator = null;
let telao = null;
let telaoDisplay = null;
let blocker = null;
let settings;

const displayLabel = (d, i) => d.label || `Tela ${i + 1} (${d.size.width}×${d.size.height})`;

function openTelao(displayId, url) {
  const all = screen.getAllDisplays();
  const d = all.find((x) => x.id === displayId) ?? all.find((x) => x.id !== screen.getPrimaryDisplay().id) ?? screen.getPrimaryDisplay();
  telaoDisplay = d;
  settings.set("telaoDisplay", d.id);
  if (!telao || telao.isDestroyed()) {
    telao = new BrowserWindow({
      x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
      frame: false, fullscreen: true, backgroundColor: "#000000", show: false, autoHideMenuBar: true,
      title: "Base Lyrics · Telão",
      webPreferences: { preload: join(here, "preload.cjs"), contextIsolation: true, sandbox: true },
    });
    telao.setMenuBarVisibility(false);
    telao.loadURL(url);
    telao.once("ready-to-show", () => telao.show());
    telao.on("closed", () => {
      telao = null;
      if (blocker !== null) powerSaveBlocker.stop(blocker);
      blocker = null;
    });
    blocker = powerSaveBlocker.start("prevent-display-sleep");
  } else {
    telao.setFullScreen(false);
    telao.setBounds(d.bounds);
    telao.setFullScreen(true);
  }
  const i = all.findIndex((x) => x.id === d.id);
  return { label: displayLabel(d, i) };
}

app.whenReady().then(async () => {
  const dir = app.getPath("userData");
  mkdirSync(dir, { recursive: true });
  settings = settingsStore(dir);
  Menu.setApplicationMenu(null);
  const engine = await createEngine({ dataDir: dir, apiUrl: API, appUrl: APP, secrets: createSecrets(dir), port: Number(process.env.LYRICS_PORT || 3021) });
  let srv;
  for (let p = Number(process.env.LYRICS_PORT || 3021); !srv && p < 3030; p++) {
    srv = await startLocalServer({ engine, rendererDir: join(here, "../app/renderer"), port: p }).catch(() => null);
  }
  if (!srv) throw new Error("Não deu para abrir o servidor local (portas 3021 a 3029 ocupadas).");
  // Mantém o endereço com a chave local: as janelas entram sem PIN.
  const withKey = (path) => `http://127.0.0.1:${srv.port}${path}?k=${srv.localKey}`;

  ipcMain.handle("displays", () => {
    const primary = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d, i) => ({ id: d.id, label: displayLabel(d, i), primary: d.id === primary }));
  });
  ipcMain.handle("telao:open", (_e, id) => {
    return openTelao(Number(id), withKey("/telao"));
  });
  ipcMain.handle("telao:close", () => {
    telao?.close();
  });
  ipcMain.handle("telao:info", () => {
    if (!telao || !telaoDisplay) return { open: false, label: "" };
    const all = screen.getAllDisplays();
    const i = all.findIndex((x) => x.id === telaoDisplay.id);
    return { open: true, label: i >= 0 && all[i].id !== screen.getPrimaryDisplay().id ? `Projetor (${displayLabel(all[i], i)})` : displayLabel(telaoDisplay, Math.max(0, i)) };
  });

  operator = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1200, minHeight: 760, backgroundColor: "#07110B", title: "Base Lyrics", show: false,
    webPreferences: { preload: join(here, "preload.cjs"), contextIsolation: true, sandbox: true },
  });
  operator.loadURL(withKey("/operador"));
  operator.once("ready-to-show", () => {
    operator.maximize();
    operator.show();
  });
  operator.on("closed", () => app.quit());
  // Links externos não abrem dentro do programa.
  for (const w of [operator]) w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  // Abre o telão sozinho no monitor de antes (se ele estiver ligado).
  const saved = settings.get("telaoDisplay");
  if (saved && screen.getAllDisplays().some((d) => d.id === saved) && screen.getAllDisplays().length > 1) {
    openTelao(saved, withKey("/telao"));
  }
  screen.on("display-removed", (_e, d) => {
    if (telaoDisplay && d.id === telaoDisplay.id) telao?.close();
  });

  app.on("second-instance", () => {
    if (operator) {
      if (operator.isMinimized()) operator.restore();
      operator.focus();
    }
  });
  app.on("before-quit", () => engine.stop());

  // Atualização automática (GitHub Releases). Só no programa instalado.
  if (app.isPackaged) {
    const { autoUpdater } = updaterPkg;
    autoUpdater.autoDownload = true;
    autoUpdater.checkForUpdatesAndNotify().catch(() => undefined);
    setInterval(() => autoUpdater.checkForUpdatesAndNotify().catch(() => undefined), 6 * 3600_000);
  }
}).catch((err) => {
  // Sem isso o programa fecharia calado se algo falhar ao abrir.
  dialog.showErrorBox("Base Lyrics não abriu", String(err?.message || err));
  app.exit(1);
});

app.on("window-all-closed", () => app.quit());
