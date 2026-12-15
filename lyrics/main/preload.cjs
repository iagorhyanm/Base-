// Ponte segura entre as telas e o programa (escolher o monitor do telão).
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("baseLyrics", {
  version: process.env.BASE_LYRICS_VERSION || "",
  displays: () => ipcRenderer.invoke("displays"),
  openTelao: (id) => ipcRenderer.invoke("telao:open", id),
  closeTelao: () => ipcRenderer.invoke("telao:close"),
  telaoInfo: () => ipcRenderer.invoke("telao:info"),
});
