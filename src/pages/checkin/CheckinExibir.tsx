import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { callServer, MODE, onCheckinChange, serverNow } from "../../data/store";
import { Stage, avatarColor } from "../root/common";
import { PersonAvatar } from "../../components/Avatar";
import { type Attempt, type CheckinCode, hora, qrDataUrl, STATUS } from "./common";

export type TokenResp = { token: string; rotate: boolean; nextAt: number | null; status: CheckinCode["status"]; code: CheckinCode };

/** QR grande para o telão ou para um celular na entrada. Troca a cada 30 s. */
export default function CheckinExibir() {
  const { id } = useParams();
  const [tk, setTk] = useState<TokenResp | null>(null);
  const [img, setImg] = useState("");
  const [err, setErr] = useState("");
  const [now, setNow] = useState(serverNow());
  const [ok, setOk] = useState<Attempt[]>([]);

  // Pega o código do QR e agenda a próxima troca.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const pegar = async () => {
      try {
        const r = await callServer<TokenResp>("checkinToken", { codeId: id });
        if (!alive) return;
        setTk(r);
        setImg(await qrDataUrl(r.token));
        setErr("");
        if (r.rotate && r.nextAt) timer = setTimeout(pegar, Math.max(500, r.nextAt - serverNow() + 300));
        else timer = setTimeout(pegar, 60_000); // atualiza o status de tempos em tempos
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Não deu para gerar o QR.");
        timer = setTimeout(pegar, 5000);
      }
    };
    pegar();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id]);

  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(t);
  }, []);

  const loadOk = useCallback(
    () => callServer<{ attempts: Attempt[] }>("checkinReport", { codeId: id }).then((r) => setOk(r.attempts.filter((a) => a.result === "ok"))).catch(() => undefined),
    [id],
  );
  useEffect(() => {
    loadOk();
    return onCheckinChange(loadOk);
  }, [loadOk]);

  if (err && !tk) {
    return <Stage label="Check-in"><div style={{ padding: 60, fontSize: 26 }}>{err} <Link to="/checkin/admin">Voltar</Link></div></Stage>;
  }
  if (!tk) return <Stage label="Check-in"><div style={{ padding: 60, fontSize: 26 }}>Gerando o QR...</div></Stage>;

  return (
    <Stage label="Check-in por QR Code">
      <CheckinPainel
        tk={tk}
        img={img}
        now={now}
        okCount={ok.length}
        recent={ok.slice(0, 3).map((a) => ({ id: a.id, device: a.device, name: a.name, at: a.at }))}
        extra={
          <div className="row" style={{ gap: 10 }}>
            <Link to="/checkin/admin" className="pill outline" style={{ minHeight: 48 }}>Voltar</Link>
            <Link to={`/checkin/imprimir/${tk.code.id}`} target="_blank" className="pill outline" style={{ minHeight: 48 }}>Versão pra imprimir (QR fixo)</Link>
            {MODE === "demo" && <span className="tag" style={{ alignSelf: "center" }}>modo demo</span>}
          </div>
        }
      />
    </Stage>
  );
}

/** O QR grande, o nome do check-in e quem já chegou (usado aqui e no telão comandado pelo celular). */
export function CheckinPainel({ tk, img, now, okCount, recent, extra }: {
  tk: TokenResp; img: string; now: number; okCount: number; recent: { id: string; device?: string; name: string; at: number }[]; extra?: React.ReactNode;
}) {
  const c = tk.code;
  const left = tk.rotate && tk.nextAt ? Math.max(0, Math.ceil((tk.nextAt - now) / 1000)) : 0;
  const words = c.name.toUpperCase().split(/\s+·\s+|\s+/);
  const status = tk.status === "no_ar" ? `Check-in · no ar até ${hora(c.endsAt)}` : `Check-in · ${STATUS[tk.status].label.toLowerCase()}`;

  return (
      <div style={{ height: "100%", padding: "40px 56px", display: "flex", gap: 56, alignItems: "center" }}>
        <div className="stack" style={{ alignItems: "center", gap: 16 }}>
          <div style={{ padding: 22, borderRadius: 28, background: "var(--text)", perspective: 800 }}>
            <img key={tk.token} className="qr-flip" src={img} alt="QR Code de check-in" width={450} height={450} style={{ display: "block", width: 450, height: 450, imageRendering: "pixelated" }} />
          </div>
          {tk.rotate ? (
            <div className="row" style={{ gap: 10, fontSize: 16, fontWeight: 700, color: "var(--text-3)" }}>
              <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 15, background: `conic-gradient(var(--lime) ${Math.round((left / 30) * 360)}deg, var(--line) 0)` }} />
              Novo QR em {left} s · print não funciona
            </div>
          ) : (
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-3)" }}>QR fixo · vale o período todo</div>
          )}
        </div>

        <div className="stack" style={{ flex: 1, gap: 18, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: tk.status === "no_ar" ? "var(--lime)" : "var(--sand)", letterSpacing: 1, textTransform: "uppercase" }}>{status}</div>
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: words.join(" ").length > 22 ? 48 : 62, lineHeight: 0.95, letterSpacing: -2 }}>
            {c.name.toUpperCase()}
          </div>
          <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 26, padding: "8px 18px", borderRadius: 20, background: "var(--lime)", color: "var(--on-lime)" }}>+{c.points} pts</span>
            <span style={{ fontSize: 17, fontWeight: 700, padding: "12px 18px", borderRadius: 20, background: "var(--surface)" }}>Só vale na {c.placeLabel}</span>
          </div>
          <div style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.4, color: "var(--text-3)" }}>
            Abra o app da Base, toque em <b style={{ color: "var(--text)" }}>Check-in</b> e aponte a câmera.
          </div>
          <div aria-live="polite" style={{ padding: "18px 20px", borderRadius: 22, background: "var(--surface)", display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="row" style={{ alignItems: "baseline", gap: 10 }}>
              <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 44, color: "var(--lime)", lineHeight: 1 }}>{okCount}</span>
              <span style={{ fontSize: 18, fontWeight: 700 }}>já chegaram</span>
            </div>
            <div className="stack" style={{ gap: 6 }}>
              {recent.map((a, i) => (
                <div key={a.id} className="row slide-in" style={{ gap: 10, fontSize: 16, fontWeight: 700 }}>
                  <PersonAvatar id={a.device} name={a.name} color={avatarColor(i)} size={30} fontSize={11} />
                  {a.name}
                  <span className="muted" style={{ marginLeft: "auto", fontSize: 14, fontWeight: 600 }}>{hora(a.at)}</span>
                </div>
              ))}
            </div>
          </div>
          {extra}
        </div>
      </div>
  );
}
