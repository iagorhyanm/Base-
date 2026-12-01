import { useEffect, useState } from "react";
import { BellRing, Check, Copy, Download, MoreVertical, PlusSquare, Share } from "lucide-react";
import { enablePush, getInstallPrompt, isAndroid, isInAppBrowser, isIOS, notifPermission } from "../../data/push";
import { toast } from "../../components/Toast";

const Logo = () => (
  <div className="row" style={{ gap: 8, alignItems: "baseline" }}>
    <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 44, letterSpacing: -2, lineHeight: 1 }}>BASE</span>
    <span style={{ fontFamily: "var(--font-title)", fontWeight: 700, fontSize: 18, color: "var(--lime)" }}>21</span>
  </div>
);

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="card sm row" style={{ gap: 12, alignItems: "flex-start" }}>
      <span style={{ width: 28, height: 28, borderRadius: 14, background: "var(--lime)", color: "var(--on-lime)", fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{n}</span>
      <span className="grow" style={{ fontSize: 15, lineHeight: 1.45 }}>{children}</span>
    </li>
  );
}

/** Obrigatório no celular: adicionar o app na tela de início (iPhone e Android). */
export function InstallGate() {
  const [canPrompt, setCanPrompt] = useState(!!getInstallPrompt());
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const a = () => setCanPrompt(true);
    const b = () => setInstalled(true);
    window.addEventListener("base21:instalavel", a);
    window.addEventListener("base21:instalado", b);
    return () => {
      window.removeEventListener("base21:instalavel", a);
      window.removeEventListener("base21:instalado", b);
    };
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.origin);
      toast("Link copiado. Cole no Safari ou no Chrome.");
    } catch {
      toast(location.origin);
    }
  };

  return (
    <main className="px stack" style={{ minHeight: "var(--tela)", paddingTop: 36, paddingBottom: 36, gap: 20 }}>
      <Logo />
      <div>
        <h1 className="title-l" style={{ fontSize: 28 }}>Baixe o app da Base</h1>
        <p className="muted" style={{ margin: "8px 0 0", lineHeight: 1.5 }}>
          Para usar a Base, adicione o app na tela de início do seu celular. É rapidinho e não ocupa espaço.
        </p>
      </div>

      {installed ? (
        <div className="card lime stack" style={{ gap: 6 }} role="status">
          <b>App instalado!</b>
          <span>Agora feche esta página e abra a Base pelo ícone na tela de início.</span>
        </div>
      ) : isInAppBrowser() ? (
        <>
          <ol className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 10 }}>
            <Step n={1}>Este navegador (dentro do Instagram ou do Facebook) não instala apps.</Step>
            <Step n={2}>Copie o link e abra no <b>{isIOS() ? "Safari" : "Chrome"}</b>.</Step>
          </ol>
          <button type="button" className="cta" onClick={copyLink}><Copy size={18} aria-hidden="true" /> Copiar link</button>
        </>
      ) : isIOS() ? (
        <ol className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 10 }}>
          <Step n={1}>Abra esta página no <b>Safari</b> (se estiver em outro navegador).</Step>
          <Step n={2}>
            Toque em <b>Compartilhar</b> <Share size={18} style={{ verticalAlign: "-3px" }} aria-label="(ícone de compartilhar)" /> na barra de baixo.
          </Step>
          <Step n={3}>
            Role e toque em <b>Adicionar à Tela de Início</b> <PlusSquare size={18} style={{ verticalAlign: "-3px" }} aria-hidden="true" />.
          </Step>
          <Step n={4}>Toque em <b>Adicionar</b> e abra a Base pelo ícone novo.</Step>
        </ol>
      ) : (
        <>
          {canPrompt && (
            <button
              type="button"
              className="cta"
              onClick={async () => {
                const p = getInstallPrompt();
                if (!p) return;
                await p.prompt();
                const r = await p.userChoice;
                if (r.outcome === "accepted") setInstalled(true);
              }}
            >
              <Download size={20} aria-hidden="true" /> Instalar o app
            </button>
          )}
          <ol className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 10 }}>
            {!canPrompt && <Step n={1}>Abra esta página no <b>Chrome</b>.</Step>}
            <Step n={canPrompt ? 1 : 2}>
              {canPrompt ? "Se o botão não funcionar: " : ""}toque no menu <MoreVertical size={18} style={{ verticalAlign: "-3px" }} aria-label="(três pontinhos)" /> no canto de cima.
            </Step>
            <Step n={canPrompt ? 2 : 3}>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</Step>
            <Step n={canPrompt ? 3 : 4}>Abra a Base pelo ícone novo na tela de início.</Step>
          </ol>
        </>
      )}
      {!isIOS() && !isAndroid() && <p className="small muted">Abra este link no seu celular.</p>}
    </main>
  );
}

/** Obrigatório no celular: ativar as notificações. */
export function NotifGate({ onDone }: { onDone: () => void }) {
  const [perm, setPerm] = useState(notifPermission());
  const [busy, setBusy] = useState(false);

  if (perm === "unsupported") {
    return (
      <main className="px stack" style={{ minHeight: "var(--tela)", justifyContent: "center", gap: 16 }}>
        <Logo />
        <h1 className="title-l" style={{ fontSize: 26 }}>Notificações</h1>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
          {isIOS()
            ? "Seu iPhone precisa estar no iOS 16.4 ou mais novo, com a Base aberta pelo ícone da tela de início, para receber notificações."
            : "Este navegador não recebe notificações. Abra a Base pelo app instalado no Chrome."}
        </p>
        <button type="button" className="pill outline" onClick={onDone}>Continuar sem notificações por enquanto</button>
      </main>
    );
  }

  return (
    <main className="px stack" style={{ minHeight: "var(--tela)", justifyContent: "center", gap: 18 }}>
      <Logo />
      <span style={{ width: 72, height: 72, borderRadius: 24, background: "var(--lime)", color: "var(--on-lime)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <BellRing size={36} aria-hidden="true" />
      </span>
      <div>
        <h1 className="title-l" style={{ fontSize: 28 }}>Ative as notificações</h1>
        <p className="muted" style={{ margin: "8px 0 0", lineHeight: 1.5 }}>
          É assim que você fica sabendo dos momentos ao vivo no sábado, do Base Root, dos pedidos de oração e dos avisos da Base.
        </p>
      </div>
      {perm === "denied" ? (
        <div className="card stack" style={{ gap: 8 }} role="alert">
          <b>As notificações estão bloqueadas.</b>
          <span className="small" style={{ lineHeight: 1.5 }}>
            {isIOS()
              ? "Abra Ajustes › Notificações › Base 21 e ative Permitir Notificações. Depois volte aqui."
              : "Toque e segure o ícone da Base › Informações do app › Notificações › Ativar. Depois volte aqui."}
          </span>
          <button type="button" className="pill lime" onClick={() => setPerm(notifPermission())}>Já ativei</button>
        </div>
      ) : (
        <button
          type="button"
          className="cta"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await enablePush();
            setBusy(false);
            setPerm(r);
            if (r === "granted") onDone();
          }}
        >
          {busy ? "Ativando..." : <><Check size={20} aria-hidden="true" /> Ativar notificações</>}
        </button>
      )}
    </main>
  );
}
