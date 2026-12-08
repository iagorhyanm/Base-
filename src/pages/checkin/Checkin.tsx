import { MapPin, ScanLine } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import QrScanner from "qr-scanner";
import { BackButton } from "../../components/BackButton";
import { callServer, MODE } from "../../data/store";
import { hora } from "./common";

type Result =
  | { result: "ok"; points: number; late: boolean; at: number; saturdays: number; total: number; code: { name: string; placeLabel: string } }
  | { result: "longe"; distance: number; code: { name: string; placeLabel: string } }
  | { result: "repetido"; firstAt: number; code: { name: string; placeLabel: string } }
  | { result: "fora_do_horario"; startsAt: number; endsAt: number; code: { name: string; placeLabel: string } }
  | { result: "qr_expirado"; code: { name: string; placeLabel: string } }
  | { result: "impreciso"; accuracy: number }
  | { result: "sem_local" | "invalido" };

type Step = "perm" | "negado" | "scan" | "loc" | "fim";

const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);
const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace(".", ",")} km` : `${Math.round(m / 10) * 10} m`);

function posicao(): Promise<GeolocationPosition> {
  return new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }));
}

/** O jovem lê o QR, o app pega a posição e o servidor confere tudo. */
export default function Checkin() {
  const nav = useNavigate();
  const [step, setStep] = useState<Step>("perm");
  const [negado, setNegado] = useState<"camera" | "local">("camera");
  const [res, setRes] = useState<Result | null>(null);
  const [aviso, setAviso] = useState("");
  const [total, setTotal] = useState<number | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<QrScanner | null>(null);
  const busy = useRef(false);

  const loadTotal = useCallback(() => callServer<{ quarterTotal: number }>("myPoints").then((r) => setTotal(r.quarterTotal)).catch(() => undefined), []);
  useEffect(() => {
    loadTotal();
  }, [loadTotal]);

  const parar = () => {
    scanner.current?.stop();
    scanner.current?.destroy();
    scanner.current = null;
  };
  useEffect(() => parar, []);

  const conferir = useCallback(async (token: string) => {
    setStep("loc");
    let pos: GeolocationPosition;
    try {
      pos = await posicao();
    } catch (e) {
      const geo = e as GeolocationPositionError;
      if (geo?.code === 1) {
        setNegado("local");
        setStep("negado");
      } else {
        setRes({ result: "sem_local" });
        setStep("fim");
      }
      return;
    }
    try {
      const r = await callServer<Result>("checkinDo", { token, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy });
      setRes(r);
      if (r.result === "ok") {
        setTotal(null);
        loadTotal();
        navigator.vibrate?.([60, 40, 120]);
      }
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "Sem conexão. Tenta de novo.");
      setRes({ result: "invalido" });
    }
    setStep("fim");
  }, [loadTotal]);

  const abrirCamera = useCallback(() => {
    setAviso("");
    busy.current = false;
    setStep("scan");
    setTentativa((n) => n + 1);
  }, []);

  // A câmera liga quando o <video> já está na tela.
  useEffect(() => {
    if (step !== "scan" || !video.current) return;
    const sc = new QrScanner(
      video.current,
      (r) => {
        if (busy.current) return;
        const text = r.data.trim();
        if (!text.startsWith("base21:checkin:")) {
          setAviso("Esse QR não é da Base.");
          return;
        }
        busy.current = true;
        parar();
        conferir(text);
      },
      {
        preferredCamera: "environment", highlightScanRegion: false, highlightCodeOutline: false, maxScansPerSecond: 8,
        // Lê a imagem inteira (o QR pode estar longe, num canto do telão).
        calculateScanRegion: (v) => {
          const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
          return { x: 0, y: 0, width: v.videoWidth, height: v.videoHeight, downScaledWidth: Math.round(v.videoWidth * k), downScaledHeight: Math.round(v.videoHeight * k) };
        },
      },
    );
    scanner.current = sc;
    sc.start().catch(() => {
      if (scanner.current !== sc) return;
      parar();
      setNegado("camera");
      setStep("negado");
    });
    return () => {
      if (scanner.current === sc) parar();
      else sc.destroy();
    };
  }, [step, tentativa, conferir]);

  /** Pede câmera e localização juntas, explicando antes o porquê. */
  const permitir = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      s.getTracks().forEach((t) => t.stop());
    } catch {
      setNegado("camera");
      setStep("negado");
      return;
    }
    try {
      await posicao();
    } catch (e) {
      if ((e as GeolocationPositionError)?.code === 1) {
        setNegado("local");
        setStep("negado");
        return;
      }
    }
    abrirCamera();
  };

  // Quem já liberou antes vai direto para a câmera.
  useEffect(() => {
    const perms = navigator.permissions;
    if (!perms?.query) return;
    Promise.all([perms.query({ name: "camera" as PermissionName }), perms.query({ name: "geolocation" })])
      .then(([c, g]) => {
        if (c.state === "granted" && g.state === "granted") abrirCamera();
      })
      .catch(() => undefined);
  }, [abrirCamera]);

  const de = (t: number) => (new Date(t).toDateString() === new Date().toDateString() ? `hoje, ${hora(t)}` : hora(t));

  return (
    <main className="page checkin-page" style={{ background: "var(--bg)", minHeight: "100dvh" }}>
      <header className="topbar" style={{ paddingBottom: 8 }}>
        <BackButton close={false} />
        <h1 className="title-l grow">Check-in</h1>
        <Link to="/pontos" className="pill sm lime" aria-label="Ver meus pontos">{total === null ? "..." : total.toLocaleString("pt-BR")} pts</Link>
      </header>
      {MODE === "demo" && <p className="px muted" style={{ margin: "0 0 8px" }}><span className="tag">modo demo</span> A conferência roda neste aparelho, com um segredo de teste.</p>}

      {step === "perm" && (
        <section className="px stack" style={{ gap: 10, paddingTop: 8 }}>
          <div className="grid2" style={{ gap: 10 }}>
            <div className="blk sky" style={{ minHeight: 132, borderRadius: 28, padding: 16 }}>
              <ScanLine size={26} aria-hidden="true" />
              <span style={{ flex: 1 }} />
              <span style={{ fontWeight: 800, fontSize: 17 }}>Câmera</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>pra ler o QR</span>
            </div>
            <div className="blk sun" style={{ minHeight: 132, borderRadius: 28, padding: 16 }}>
              <MapPin size={26} aria-hidden="true" />
              <span style={{ flex: 1 }} />
              <span style={{ fontWeight: 800, fontSize: 17 }}>Localização</span>
              <span style={{ fontSize: 13, fontWeight: 600 }}>só na hora</span>
            </div>
          </div>
          <div className="blk cream" style={{ borderRadius: 32, padding: 20, gap: 12 }}>
            <h2 style={{ margin: 0, fontWeight: 900, fontSize: 28, lineHeight: 1, letterSpacing: -1 }}>Chegou na Base? Faz o check-in e ganha pontos.</h2>
            <p style={{ margin: 0, lineHeight: 1.45, fontSize: 15, fontWeight: 500 }}>
              A localização serve só pra confirmar que você está no local, e não fica salva.
            </p>
            <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {["Aponte pro QR na entrada", "O app confere se você está lá", "Os pontos caem na hora"].map((t, i) => (
                <li key={t} className="row" style={{ gap: 12, fontWeight: 700, fontSize: 15 }}>
                  <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: 10, background: "#07110B", color: "var(--lime)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, flexShrink: 0 }}>{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
            <button type="button" className="pill dark" style={{ minHeight: 52, marginTop: 6 }} onClick={permitir}>Permitir e abrir a câmera</button>
          </div>
        </section>
      )}

      {step === "negado" && (
        <section className="px stack" style={{ gap: 14, paddingTop: 24 }}>
          <h2 className="title-l" style={{ margin: 0 }}>{negado === "camera" ? "A câmera está bloqueada" : "A localização está bloqueada"}</h2>
          <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
            {negado === "camera" ? "Sem a câmera o app não lê o QR Code." : "Sem a localização o app não confirma que você está no local."} Para liberar:
          </p>
          {isIOS() ? (
            <ol className="muted" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
              <li>Abra os Ajustes do iPhone.</li>
              <li>{negado === "camera" ? "Toque em Privacidade e Segurança, depois Câmera." : "Toque em Privacidade e Segurança, depois Serviços de Localização (deixe ligado) e Sites do Safari: Durante o Uso."}</li>
              <li>Volte para o app da Base e tente de novo. Se ainda não pedir, feche e abra o app.</li>
            </ol>
          ) : (
            <ol className="muted" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
              <li>Toque no cadeado ao lado do endereço (no Chrome) ou abra Informações do app.</li>
              <li>Em Permissões, libere {negado === "camera" ? "Câmera" : "Local"}.</li>
              <li>Confira se o GPS do celular está ligado e tente de novo.</li>
            </ol>
          )}
          <button type="button" className="cta" onClick={permitir}>Tentar de novo</button>
        </section>
      )}

      {step === "scan" && (
        <section className="px stack" style={{ gap: 14, alignItems: "center", paddingTop: 8 }}>
          <div style={{ position: "relative", width: "100%", maxWidth: 380, aspectRatio: "1", borderRadius: 26, overflow: "hidden", background: "#000" }}>
            <video ref={video} muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <div aria-hidden="true" className="scan-frame" />
            <div aria-hidden="true" className="scanwrap"><div className="scanline" /></div>
          </div>
          <p style={{ margin: 0, fontWeight: 700 }}>Aponte para o QR Code da Base</p>
          {aviso && <p role="status" className="tag" style={{ margin: 0, background: "var(--orange, #FF7A59)", color: "#07110B" }}>{aviso}</p>}
        </section>
      )}

      {step === "loc" && (
        <section className="px stack" style={{ gap: 18, alignItems: "center", textAlign: "center", paddingTop: 48 }} aria-busy="true">
          <div style={{ position: "relative", width: 90, height: 90, display: "grid", placeItems: "center" }}>
            <span className="ping" style={{ position: "absolute", width: 60, height: 60, borderRadius: 30, background: "rgba(200,241,105,0.4)" }} />
            <svg width="44" height="54" viewBox="0 0 32 40" aria-hidden="true"><path d="M16 39s13-13 13-23A13 13 0 0 0 3 16c0 10 13 23 13 23z" fill="#C6F432" /><circle cx="16" cy="16" r="5" fill="#07110B" /></svg>
          </div>
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 24 }}>CONFERINDO SEU LOCAL</div>
          <div style={{ width: "100%", maxWidth: 320, height: 8, borderRadius: 4, background: "var(--surface)", overflow: "hidden" }}>
            <div className="fill-bar" style={{ height: "100%", background: "var(--lime)", borderRadius: 4 }} />
          </div>
          <p className="muted" style={{ margin: 0 }}>Esse QR só vale no local marcado pela liderança.</p>
        </section>
      )}

      {step === "fim" && res && <Resultado res={res} aviso={aviso} de={de} onRetry={abrirCamera} onPontos={() => nav("/pontos")} onClose={() => nav("/")} />}
    </main>
  );
}

function Resultado({ res, aviso, de, onRetry, onPontos, onClose }: { res: Result; aviso: string; de: (t: number) => string; onRetry: () => void; onPontos: () => void; onClose: () => void }) {
  if (res.result === "ok") {
    return (
      <section className="px stack" style={{ gap: 14, paddingTop: 16 }}>
        <Confete />
        <div className="pop" style={{ background: "var(--lime)", color: "#07110B", borderRadius: 28, padding: "28px 22px", textAlign: "center" }} role="status">
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 72, lineHeight: 1 }}>+{res.points}</div>
          <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 26, marginTop: 6 }}>CHECK-IN FEITO</div>
          <div style={{ fontWeight: 700, marginTop: 8 }}>{res.code.name} · {de(res.at)}</div>
          {res.late && <div style={{ fontWeight: 600, marginTop: 4 }}>Chegou depois do horário, então valeu um pouco menos.</div>}
          {res.saturdays > 0 && <div style={{ fontWeight: 600, marginTop: 4 }}>{res.saturdays} {res.saturdays === 1 ? "sábado" : "sábados"} na classe</div>}
        </div>
        <button type="button" className="cta" onClick={onPontos}>Ver meus pontos</button>
        <button type="button" className="pill outline" onClick={onClose}>Fechar</button>
      </section>
    );
  }
  const map: Record<string, { bg: string; title: string; text: string }> = {
    longe: { bg: "#FF7A59", title: "VOCÊ NÃO ESTÁ NO LOCAL", text: "" },
    repetido: { bg: "#FFD23F", title: "CHECK-IN JÁ FEITO", text: "" },
    fora_do_horario: { bg: "#FFD23F", title: "FORA DO HORÁRIO", text: "" },
    qr_expirado: { bg: "#FFD23F", title: "QR EXPIRADO", text: "Esse QR já mudou. Aponte de novo para a tela, que o código novo vale." },
    impreciso: { bg: "#FFD23F", title: "GPS IMPRECISO", text: "" },
    sem_local: { bg: "#FFD23F", title: "SEM LOCALIZAÇÃO", text: "Não deu para pegar sua posição. Confira se o GPS está ligado e tente de novo, de preferência perto de uma janela." },
    invalido: { bg: "#FFD23F", title: "QR INVÁLIDO", text: aviso || "Esse QR não é de um check-in ativo da Base." },
  };
  const m = { ...map[res.result] };
  if (res.result === "longe") m.text = `Esse QR só vale na ${res.code.placeLabel}. Pelo seu GPS você está a uns ${km(res.distance)}. Chegando lá, tenta de novo!`;
  if (res.result === "repetido") m.text = `Você já registrou presença com esse QR ${de(res.firstAt)}. Os pontos já estão na sua conta.`;
  if (res.result === "fora_do_horario") m.text = `Esse check-in vale das ${hora(res.startsAt)} às ${hora(res.endsAt)}${new Date(res.startsAt).toDateString() !== new Date().toDateString() ? ` do dia ${new Date(res.startsAt).toLocaleDateString("pt-BR")}` : ""}.`;
  if (res.result === "impreciso") m.text = `O GPS está com precisão de uns ${km(res.accuracy)}. Espere uns segundos, de preferência ao ar livre ou perto de uma janela, e tente de novo.`;

  return (
    <section className="px stack" style={{ gap: 14, paddingTop: 16 }}>
      <div className="pop" role="alert" style={{ background: m.bg, color: "#07110B", borderRadius: 28, padding: "26px 22px" }}>
        <div style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 26 }}>{m.title}</div>
        <p style={{ margin: "10px 0 0", fontWeight: 600, lineHeight: 1.45 }}>{m.text}</p>
      </div>
      {res.result === "repetido" ? (
        <button type="button" className="cta" onClick={onPontos}>Ver meus pontos</button>
      ) : (
        <button type="button" className="cta" onClick={onRetry}>Tentar de novo</button>
      )}
      <button type="button" className="pill outline" onClick={onClose}>Fechar</button>
    </section>
  );
}

/** Confete leve (some sozinho; desligado com movimento reduzido). */
function Confete() {
  const cores = ["#C6F432", "#F5F0E6", "#FF7A59", "#5BC0EB", "#B69CFF"];
  return (
    <div aria-hidden="true" className="confete">
      {Array.from({ length: 28 }, (_, i) => (
        <i key={i} style={{ left: `${(i * 37) % 100}%`, background: cores[i % cores.length], animationDelay: `${(i % 7) * 0.08}s`, transform: `rotate(${i * 29}deg)` }} />
      ))}
    </div>
  );
}
