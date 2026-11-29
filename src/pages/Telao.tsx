import { liveKindLabel, momentResults, useAppState, useOnlineCount } from "../data/store";
import { LiveResults } from "../components/LiveResults";

/** Tela cheia para projetar na sala. Abra em /telao no computador do projetor. */
export default function Telao() {
  const s = useAppState();
  const online = useOnlineCount();
  const m = s.live;
  const live = m?.status === "live";

  return (
    <main className="telao">
      <header className="row" style={{ justifyContent: "space-between" }}>
        <div className="row" style={{ gap: 10, alignItems: "baseline" }}>
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: "clamp(28px, 3vw, 48px)", letterSpacing: -1 }}>BASE</span>
          <span style={{ fontFamily: "var(--font-title)", fontWeight: 700, fontSize: "clamp(14px, 1.4vw, 22px)", color: "var(--lime)" }}>21</span>
        </div>
        {live && (
          <span className="row" style={{ gap: 10, fontWeight: 900, letterSpacing: 1, fontSize: "clamp(14px, 1.4vw, 22px)" }}>
            <span className="live-dot" aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 8 }} /> AO VIVO
          </span>
        )}
      </header>

      {m ? (
        <>
          <div>
            <div className="kicker" style={{ fontSize: "clamp(14px, 1.4vw, 22px)" }}>
              {liveKindLabel(m.kind)}{live ? "" : " · encerrado"}
            </div>
            <h1 className="live-q" style={{ margin: "1vh 0 0" }}>{m.question}</h1>
          </div>
          <div style={{ flex: 1 }}>
            {m.kind === "aviso" ? null : <LiveResults moment={m} big />}
          </div>
          <footer className="muted" style={{ fontSize: "clamp(16px, 1.6vw, 26px)" }}>
            {Math.min(momentResults(m).interacted, online)} de {online} já interagiram
          </footer>
        </>
      ) : (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <h1 className="live-q" style={{ margin: 0 }}>SÁBADO É DIA DE BASE</h1>
          <p className="muted" style={{ fontSize: "clamp(18px, 2vw, 30px)" }}>Abre o app da Base no seu telefone. O próximo momento aparece aqui.</p>
        </div>
      )}
    </main>
  );
}
