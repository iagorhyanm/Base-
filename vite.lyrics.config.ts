import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

/** Telas do Base Lyrics (operador, telão e controle no Wi-Fi). Saída: lyrics/app/renderer. */
export default defineConfig({
  root: resolve(__dirname, "lyrics/renderer"),
  base: "/",
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, "lyrics/app/renderer"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        operador: resolve(__dirname, "lyrics/renderer/operador.html"),
        telao: resolve(__dirname, "lyrics/renderer/telao.html"),
        remote: resolve(__dirname, "lyrics/renderer/remote.html"),
      },
    },
  },
});
