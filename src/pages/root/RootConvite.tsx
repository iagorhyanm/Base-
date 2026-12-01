import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { rootCall, useAppState } from "../../data/store";
import { toast } from "../../components/Toast";
import { Logo } from "../../components/Logo";

const KEY = "base21:root-assistindo";
const PLAYING = "base21:root-jogando";
const vibrate = () => {
  try {
    navigator.vibrate?.(60);
  } catch {
    /* sem suporte */
  }
};

/**
 * Convite do Base Root: sobe em qualquer tela quando um jogo abre a sala.
 * Participar não é obrigatório: "Só vou assistir" fecha e deixa um aviso pequeno.
 */
export function RootConvite() {
  const s = useAppState();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const game = s.rootActive;
  const [watching, setWatching] = useState<string | null>(() => sessionStorage.getItem(KEY));
  const playing = sessionStorage.getItem(PLAYING);
  const [name, setName] = useState(s.user.name);
  const [busy, setBusy] = useState(false);

  useEffect(() => setName(s.user.name), [s.user.name]);
  const inGame = pathname.startsWith("/root/");
  const isPlaying = !!game && playing === game.id;
  const show = !!game && !inGame && (isPlaying || game.status === "lobby" || game.status === "result" || game.status === "leaderboard");
  const sheet = show && !isPlaying && watching !== game!.id && game!.status === "lobby";
  const bar = show && (isPlaying || watching === game!.id);

  useEffect(() => {
    if (sheet) vibrate();
  }, [sheet]);

  if (!game || (!sheet && !bar)) return null;

  const join = async () => {
    setBusy(true);
    try {
      await rootCall("rootJoin", { gameId: game.id, nickname: name });
      sessionStorage.setItem(PLAYING, game.id);
      navigate(`/root/jogar/${game.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Não deu para entrar.");
    } finally {
      setBusy(false);
    }
  };

  if (bar) {
    return (
      <div role="status" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: "calc(var(--nav-h) + 16px)", width: "calc(100% - 40px)", maxWidth: 440, zIndex: 40, padding: 16, borderRadius: 20, background: "var(--surface)", border: "1.5px solid var(--line)", display: "flex", alignItems: "center", gap: 12 }}>
        <span className="grow" style={{ fontSize: 14, lineHeight: 1.4 }}>
          {isPlaying ? "Você está no Base Root." : "Base Root no telão. Se mudar de ideia, dá pra entrar antes da próxima pergunta."}
        </span>
        {isPlaying ? (
          <button type="button" className="pill lime sm" onClick={() => navigate(`/root/jogar/${game.id}`)}>Voltar pro jogo</button>
        ) : (
          <button type="button" className="pill lime sm" disabled={busy || game.status === "question"} onClick={join}>Entrar</button>
        )}
      </div>
    );
  }

  return (
    <div className="modal-bg" style={{ background: "rgba(8,17,12,0.6)" }}>
      <div className="sheet-up" role="dialog" aria-modal="true" aria-label="Convite para o Base Root" style={{ width: "100%", maxWidth: 480, padding: "28px 24px calc(32px + env(safe-area-inset-bottom))", borderRadius: "28px 28px 0 0", background: "var(--text)", color: "var(--on-lime)", display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className="live-dot" aria-hidden="true" />
          <span style={{ fontSize: 12, fontWeight: 900, letterSpacing: 1 }}>AO VIVO NA BASE · AGORA</span>
        </div>
        <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 52, lineHeight: 0.9, letterSpacing: -2 }}><Logo height={40} label="Base" style={{ marginBottom: 8 }} /><span style={{ color: "#3B6D11" }}>ROOT</span></div>
        <div style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.4 }}>{game.title} começando no telão.</div>
        <label htmlFor="apelido-root" style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.5, color: "var(--mid)", marginTop: 4 }}>Seu nome no jogo</label>
        <input id="apelido-root" className="field paper" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} style={{ height: 52, marginTop: -8, fontSize: 17, fontWeight: 700 }} />
        <button type="button" disabled={busy || !name.trim()} onClick={join} style={{ minHeight: 58, borderRadius: 29, border: 0, background: "var(--on-lime)", color: "var(--lime)", fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 20 }}>
          {busy ? "ENTRANDO..." : "QUERO JOGAR"}
        </button>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem(KEY, game.id);
            setWatching(game.id);
          }}
          style={{ minHeight: 48, borderRadius: 24, border: "2px solid var(--on-lime)", background: "transparent", color: "var(--on-lime)", fontSize: 15, fontWeight: 700 }}
        >
          Só vou assistir
        </button>
      </div>
    </div>
  );
}
