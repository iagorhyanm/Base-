import { createRoot } from "react-dom/client";
import "./fonts";
import "./lyrics.css";
import { useConn } from "./conn";
import { Operador } from "./Operador";

function App() {
  const c = useConn("local");
  if (!c.snapshot)
    return (
      <div className="tv-wait">
        BASE<span>.</span>
        <small>{c.connected ? "Carregando…" : "Ligando o Base Lyrics…"}</small>
      </div>
    );
  return <Operador conn={c} />;
}
createRoot(document.getElementById("root")!).render(<App />);
