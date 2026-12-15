import { createRoot } from "react-dom/client";
import "./fonts";
import "./lyrics.css";
import { useConn } from "./conn";
import { TelaoView } from "./TelaoView";

/** Janela do telão (projetor): sem cursor, sem moldura; mostra o que o operador manda. */
function Telao() {
  const c = useConn("local");
  if (!c.snapshot) return <div className="tv-wait">BASE<span>.</span></div>;
  return (
    <div className="tv-root">
      <TelaoView snap={c.snapshot} live />
    </div>
  );
}

document.body.classList.add("telao-body");
createRoot(document.getElementById("root")!).render(<Telao />);
