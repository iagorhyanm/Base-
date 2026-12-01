import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles.css";

// Android/Chrome: guarda o pedido de instalação para o botão "Instalar o app".
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  (window as unknown as { __bip?: Event }).__bip = e;
  window.dispatchEvent(new Event("base21:instalavel"));
});
window.addEventListener("appinstalled", () => window.dispatchEvent(new Event("base21:instalado")));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

// O service worker é obrigatório para instalar o app e para as notificações.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}
