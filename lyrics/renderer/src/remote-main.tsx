import { createRoot } from "react-dom/client";
import "./fonts";
import "../../../src/styles.css";
import "./lyrics.css";
import { useConn } from "./conn";
import { LyricsRemote, PinEntry } from "../../../src/pages/lyrics/LyricsRemote";

/** Controle pelo celular no Wi-Fi da igreja (funciona sem internet). */
function App() {
  const c = useConn("phone");
  if (!c.role || c.role === "local")
    return <PinEntry where="Wi-Fi da igreja" connected={c.connected} error={c.helloError} onPin={(pin, name) => c.login(pin, name)} />;
  if (!c.view) return <PinEntry where="Wi-Fi da igreja" connected={c.connected} error="" busy onPin={() => undefined} />;
  return <LyricsRemote view={c.view} role={c.role} connected={c.connected} via="Wi-Fi da igreja" send={c.send} />;
}
createRoot(document.getElementById("root")!).render(<App />);
