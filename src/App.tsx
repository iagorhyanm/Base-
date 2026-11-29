import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { BottomNav } from "./components/BottomNav";
import { Toaster } from "./components/Toast";
import { startDemoClass, useCoordinator } from "./data/store";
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

const COM_BARRA = ["/", "/agenda", "/licao", "/perfil"];

export default function App() {
  const { pathname, hash } = useLocation();
  const coord = useCoordinator();

  // Modo demonstração: na aba do coordenador, a "classe de exemplo" responde aos momentos.
  useEffect(() => (coord ? startDemoClass() : undefined), [coord]);

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  if (pathname === "/telao") return <Telao />;

  return (
    <div className="app">
      <Routes>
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
      <Toaster />
    </div>
  );
}
