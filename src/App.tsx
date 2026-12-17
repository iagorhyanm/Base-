import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { BottomNav } from "./components/BottomNav";
import { Toaster } from "./components/Toast";
import { init, markInstalled, setRoute, startTelao, useAppState, useCan } from "./data/store";
import { getIdentity, MODE } from "./data/api";
import { isMobile, isStandalone, notifPermission, syncPushSubscription } from "./data/push";
import Feed from "./pages/Feed";
import Agenda from "./pages/Agenda";
import Sabado from "./pages/Sabado";
import NovoPost from "./pages/NovoPost";
import Licao from "./pages/Licao";
import Estudo from "./pages/Estudo";
import Oracao from "./pages/Oracao";
import Perfil from "./pages/Perfil";
import PerfilPublico from "./pages/PerfilPublico";
import AoVivo from "./pages/AoVivo";
import Notificacoes from "./pages/Notificacoes";
import Entrar from "./pages/entrada/Entrar";
import { InstallGate, NotifGate } from "./pages/entrada/Gates";
import Grupos from "./pages/grupos/Grupos";
import Grupo from "./pages/grupos/Grupo";
import GrupoEditor from "./pages/grupos/GrupoEditor";
import Direcao from "./pages/direcao/Direcao";
import RootLista from "./pages/root/RootLista";
import RootEditor from "./pages/root/RootEditor";
import RootTelao from "./pages/root/RootTelao";
import RootJogar from "./pages/root/RootJogar";
import RootEntrar from "./pages/root/RootEntrar";
import { RootConvite } from "./pages/root/RootConvite";
import Pontos from "./pages/checkin/Pontos";
import { Logo } from "./components/Logo";
import { SideAside, SideNav } from "./components/SideNav";

// Mapa e leitor de QR são pesados: só carregam quando a tela abre.
const CheckinAdmin = lazy(() => import("./pages/checkin/CheckinAdmin"));
const CheckinExibir = lazy(() => import("./pages/checkin/CheckinExibir"));
const CheckinImprimir = lazy(() => import("./pages/checkin/CheckinImprimir"));
const Checkin = lazy(() => import("./pages/checkin/Checkin"));
const Projecao = lazy(() => import("./pages/telao/Projecao"));
const Controle = lazy(() => import("./pages/telao/Controle"));
const Slides = lazy(() => import("./pages/slides/Slides"));
const LyricsCloud = lazy(() => import("./pages/lyrics/LyricsCloud"));
const LyricsPainel = lazy(() => import("./pages/lyrics/LyricsRoutes"));
const Admin = lazy(() => import("./pages/admin/Admin"));
const Membros = lazy(() => import("./pages/admin/Membros"));
const LyricsAoVivo = lazy(() => import("./pages/lyrics/web/LyricsAoVivo"));
const LyricsTelaoTela = lazy(() => import("./pages/lyrics/web/LyricsTelaoTela"));
const Carregando = () => <p className="px muted" style={{ padding: 40 }}>Carregando...</p>;

const COM_BARRA = ["/", "/agenda", "/licao", "/perfil"];

/**
 * No celular, instalar o app e ativar as notificações é obrigatório.
 * No computador (telão, Base Root, painel) não pede.
 */
const mobileGate = () => isMobile() && MODE === "remote";

/** true quando a tela bate com a media query (atualiza ao girar ou redimensionar). */
function useMedia(q: string) {
  const [ok, setOk] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setOk(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [q]);
  return ok;
}

export default function App() {
  const { pathname, hash } = useLocation();
  const s = useAppState();
  const isTelao = pathname === "/telao";
  const isRootTelao = pathname.startsWith("/root/telao/");
  const isRootAdmin = pathname === "/root" || pathname.startsWith("/root/criar") || pathname.startsWith("/root/editar");
  const isCheckinAdmin = pathname.startsWith("/checkin/admin") || pathname.startsWith("/checkin/exibir/") || pathname.startsWith("/checkin/imprimir/");
  const podeRoot = useCan("root");
  const podeCheckin = useCan("checkin");
  const podeTelao = useCan("telao");
  const isControle = pathname === "/controle" || pathname === "/slides" || pathname === "/lyrics" || pathname.startsWith("/lyrics/");
  // Controle do Base Lyrics pela internet: entra com o PIN, sem precisar de conta.
  const isLyricsRemote = /^\/r\/\d{4}$/.test(pathname);
  // Janela do telão do Base Lyrics no navegador: recebe tudo da aba do operador.
  const isLyricsTela = pathname === "/lyrics/telao-tela";
  // Tablet e computador: menu lateral; computador largo: coluna da direita.
  const wide = useMedia("(min-width: 768px)");
  const desk = useMedia("(min-width: 1360px)");
  const [notifOk, setNotifOk] = useState(() => !mobileGate() || notifPermission() === "granted");

  useEffect(() => {
    // Telões não precisam de conta: só leem o que está no ar.
    if (isLyricsTela) return;
    if (isTelao || isLyricsRemote || (isRootTelao && !getIdentity())) startTelao();
    else init();
    // Abre a conexão uma vez só, ao carregar o app.
  }, []);

  // Com a conta aberta: marca "app instalado" e mantém a inscrição das notificações em dia.
  useEffect(() => {
    if (!s.user.id) return;
    if (isStandalone()) markInstalled();
    syncPushSubscription().catch(() => undefined);
  }, [s.user.id]);

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  useEffect(() => setRoute(pathname), [pathname]);

  if (isTelao) {
    return (
      <Suspense fallback={null}>
        <Projecao />
      </Suspense>
    );
  }
  if (isLyricsTela) {
    return (
      <Suspense fallback={null}>
        <LyricsTelaoTela />
      </Suspense>
    );
  }
  if (isLyricsRemote) {
    return (
      <Suspense fallback={null}>
        <Routes><Route path="/r/:code" element={<LyricsCloud />} /></Routes>
      </Suspense>
    );
  }
  if (isRootTelao) {
    return (
      <>
        <Routes><Route path="/root/telao/:gameId" element={<RootTelao />} /></Routes>
        <Toaster />
      </>
    );
  }

  // Celular fora do app instalado: primeiro instalar (no iPhone, a conta do Safari não passa para o app).
  if (mobileGate() && !isStandalone()) {
    return (
      <div className="app">
        <InstallGate />
        <Toaster />
      </div>
    );
  }

  if (s.error) {
    return (
      <main className="app px" style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 16 }}>
        <h1 className="title-l">Sem conexão</h1>
        <p className="muted" style={{ margin: 0 }}>{s.error}</p>
        <button type="button" className="cta" onClick={() => location.reload()}>Tentar de novo</button>
      </main>
    );
  }

  if (!s.ready) {
    return (
      <main className="app" style={{ display: "flex", alignItems: "center", justifyContent: "center" }} aria-busy="true">
        <Logo height={40} label="" />
        <span className="sr-only">Carregando</span>
      </main>
    );
  }

  if (s.needsOnboarding) {
    return (
      <div className="app entrada">
        <Entrar />
        <Toaster />
      </div>
    );
  }

  if (!notifOk) {
    return (
      <div className="app">
        <NotifGate onDone={() => setNotifOk(true)} />
        <Toaster />
      </div>
    );
  }

  if (isRootAdmin) {
    return (
      <>
        {podeRoot ? (
          <Routes>
            <Route path="/root" element={<RootLista />} />
            <Route path="/root/criar" element={<RootEditor />} />
            <Route path="/root/editar/:id" element={<RootEditor />} />
          </Routes>
        ) : (
          <main className="root-wide px stack" style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
            <h1 className="title-l">Base Root</h1>
            <p className="muted" style={{ margin: 0 }}>Criar e comandar quizzes é com quem tem a tag certa (por exemplo, Professor ou Coordenador).</p>
            <a href="/" className="pill outline">Voltar pro feed</a>
          </main>
        )}
        <Toaster />
      </>
    );
  }

  if (pathname === "/lyrics/ao-vivo" && podeTelao) {
    return (
      <Suspense fallback={<Carregando />}>
        <LyricsAoVivo />
        <Toaster />
      </Suspense>
    );
  }
  if (isControle) {
    return (
      <div className="app">
        {podeTelao ? (
          <Suspense fallback={<Carregando />}>
            {pathname === "/slides" ? <Slides /> : pathname.startsWith("/lyrics") ? <LyricsPainel /> : <Controle />}
          </Suspense>
        ) : (
          <main className="px stack" style={{ minHeight: "100dvh", justifyContent: "center", alignItems: "center", textAlign: "center" }}>
            <h1 className="title-l">Controle remoto</h1>
            <p className="muted" style={{ margin: 0 }}>Comandar o telão é com quem tem a tag certa (por exemplo, Professor ou Coordenador).</p>
            <a href="/" className="pill outline">Voltar pro feed</a>
          </main>
        )}
        <Toaster />
      </div>
    );
  }

  if (isCheckinAdmin) {
    return (
      <>
        {podeCheckin ? (
          <Suspense fallback={<Carregando />}>
            <Routes>
              <Route path="/checkin/admin" element={<CheckinAdmin />} />
              <Route path="/checkin/exibir/:id" element={<CheckinExibir />} />
              <Route path="/checkin/imprimir/:id" element={<CheckinImprimir />} />
            </Routes>
          </Suspense>
        ) : (
          <main className="root-wide px stack" style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
            <h1 className="title-l">Check-in</h1>
            <p className="muted" style={{ margin: 0 }}>Criar QR Codes de check-in é com a liderança (Professor, Coordenador ou Diretoria).</p>
            <a href="/" className="pill outline">Voltar pro feed</a>
          </main>
        )}
        <Toaster />
      </>
    );
  }

  return (
    <div className="app com-menu">
      {wide && <SideNav />}
      {desk && <SideAside />}
      <Routes>
        <Route path="/checkin" element={<Suspense fallback={<Carregando />}><Checkin /></Suspense>} />
        <Route path="/pontos" element={<Pontos />} />
        <Route path="/root/jogar/:gameId" element={<RootJogar />} />
        <Route path="/root/entrar" element={<RootEntrar />} />
        <Route path="/" element={<Feed />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/sabado" element={<Sabado />} />
        <Route path="/novo" element={<NovoPost />} />
        <Route path="/licao" element={<Licao />} />
        <Route path="/licao/:dia" element={<Estudo />} />
        <Route path="/oracao" element={<Oracao />} />
        <Route path="/grupos" element={<Grupos />} />
        <Route path="/grupos/novo" element={<GrupoEditor />} />
        <Route path="/grupos/:id" element={<Grupo />} />
        <Route path="/grupos/:id/editar" element={<GrupoEditor />} />
        <Route path="/direcao" element={<Direcao />} />
        <Route path="/admin" element={s.user.cargo !== "jovem" ? <Suspense fallback={<Carregando />}><Admin /></Suspense> : <Navigate to="/" replace />} />
        <Route path="/admin/membros" element={s.user.cargo === "diretor" ? <Suspense fallback={<Carregando />}><Membros /></Suspense> : <Navigate to="/" replace />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="/pessoa/:id" element={<PerfilPublico />} />
        <Route path="/ao-vivo" element={<AoVivo />} />
        <Route path="/notificacoes" element={<Notificacoes />} />
        <Route path="*" element={<Feed />} />
      </Routes>
      {!wide && COM_BARRA.includes(pathname) && <BottomNav />}
      <RootConvite />
      <Toaster />
    </div>
  );
}
