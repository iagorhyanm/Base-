import { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { BottomNav } from "./components/BottomNav";
import { Toaster } from "./components/Toast";
import { coordRequestedByUrl, init, setRoute, startTelao, useAppState, useCoordinator } from "./data/store";
import { getIdentity } from "./data/api";
import { PinDialog } from "./components/PinDialog";
import Feed from "./pages/Feed";
import Agenda from "./pages/Agenda";
import Sabado from "./pages/Sabado";
import NovoPost from "./pages/NovoPost";
import Licao from "./pages/Licao";
import Estudo from "./pages/Estudo";
import Oracao from "./pages/Oracao";
import ChatPG from "./pages/ChatPG";
import Perfil from "./pages/Perfil";
import AoVivo from "./pages/AoVivo";
import Telao from "./pages/Telao";
import Notificacoes from "./pages/Notificacoes";
import Entrar from "./pages/Entrar";
import RootLista from "./pages/root/RootLista";
import RootEditor from "./pages/root/RootEditor";
import RootTelao from "./pages/root/RootTelao";
import RootJogar from "./pages/root/RootJogar";
import RootEntrar from "./pages/root/RootEntrar";
import { RootConvite } from "./pages/root/RootConvite";

const COM_BARRA = ["/", "/agenda", "/licao", "/perfil"];

export default function App() {
  const { pathname, hash } = useLocation();
  const s = useAppState();
  const isTelao = pathname === "/telao";
  const isRootTelao = pathname.startsWith("/root/telao/");
  const isRootAdmin = pathname === "/root" || pathname.startsWith("/root/criar") || pathname.startsWith("/root/editar");
  const coord = useCoordinator();
  const [askPin, setAskPin] = useState(coordRequestedByUrl);

  useEffect(() => {
    // Telões não precisam de apelido: só leem o que está no ar.
    if (isTelao || (isRootTelao && !getIdentity())) startTelao();
    else init();
    // Abre a conexão uma vez só, ao carregar o app.
  }, []);

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  useEffect(() => setRoute(pathname), [pathname]);

  if (isTelao) return <Telao />;
  if (isRootTelao) {
    return (
      <>
        <Routes><Route path="/root/telao/:gameId" element={<RootTelao />} /></Routes>
        <Toaster />
      </>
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
        <span style={{ fontFamily: "var(--font-title)", fontWeight: 900, fontSize: 40, letterSpacing: -1 }}>
          BASE <span style={{ color: "var(--lime)", fontSize: 16 }}>21</span>
        </span>
        <span className="sr-only">Carregando</span>
      </main>
    );
  }

  if (s.needsOnboarding) {
    return (
      <div className="app">
        <Entrar />
        <Toaster />
      </div>
    );
  }

  if (isRootAdmin) {
    return (
      <>
        {coord ? (
          <Routes>
            <Route path="/root" element={<RootLista />} />
            <Route path="/root/criar" element={<RootEditor />} />
            <Route path="/root/editar/:id" element={<RootEditor />} />
          </Routes>
        ) : (
          <main className="root-wide px stack" style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
            <h1 className="title-l">Base Root</h1>
            <p className="muted" style={{ margin: 0 }}>Criar e comandar quizzes é com o coordenador.</p>
            <button type="button" className="cta" style={{ maxWidth: 360 }} onClick={() => setAskPin(true)}>Digitar o PIN do coordenador</button>
          </main>
        )}
        {askPin && <PinDialog onClose={() => setAskPin(false)} />}
        <Toaster />
      </>
    );
  }

  return (
    <div className="app">
      <Routes>
        <Route path="/root/jogar/:gameId" element={<RootJogar />} />
        <Route path="/root/entrar" element={<RootEntrar />} />
        <Route path="/" element={<Feed />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/sabado" element={<Sabado />} />
        <Route path="/novo" element={<NovoPost />} />
        <Route path="/licao" element={<Licao />} />
        <Route path="/licao/:dia" element={<Estudo />} />
        <Route path="/oracao" element={<Oracao />} />
        <Route path="/pg" element={<ChatPG />} />
        <Route path="/perfil" element={<Perfil />} />
        <Route path="/ao-vivo" element={<AoVivo />} />
        <Route path="/notificacoes" element={<Notificacoes />} />
        <Route path="*" element={<Feed />} />
      </Routes>
      {COM_BARRA.includes(pathname) && <BottomNav />}
      {askPin && <PinDialog onClose={() => setAskPin(false)} />}
      <RootConvite />
      <Toaster />
    </div>
  );
}
