/**
 * /admin — Administração da Base. Só liderança (Diretor, Coordenador, Professor).
 * "No sábado" é igual para todos; a segunda seção muda com o cargo da conta.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BarChart3, Bell, ChevronRight, MapPin, Music, Radio, Tag, Trophy, UserCog, Users } from "lucide-react";
import { BackButton } from "../../components/BackButton";
import { IconeAdmin } from "../../components/IconeAdmin";
import { callServer, onTopics, useAppState } from "../../data/store";
import "./admin.css";

type Room = { id: string; code: string; name: string; online: boolean };

export function useLyricsRooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const load = useCallback(() => {
    callServer<Room[]>("lyricsRooms").then(setRooms).catch(() => setRooms([]));
  }, []);
  useEffect(() => {
    load();
    const off = onTopics((t) => {
      if (t.includes("*") || t.includes("screens")) load();
    });
    const t = setInterval(load, 15_000);
    return () => {
      off();
      clearInterval(t);
    };
  }, [load]);
  return rooms;
}

function Quadro({ to, name, sub, color, icon, badge, disabled }: { to: string; name: string; sub?: string; color: string; icon: ReactNode; badge?: string; disabled?: boolean }) {
  const body = (
    <>
      <span className="adm-ico" style={{ background: color }}>{icon}</span>
      {badge && <span className="adm-badge">{badge}</span>}
      <span className="adm-txt">
        <b>{name}</b>
        {sub && <small>{sub}</small>}
      </span>
    </>
  );
  if (disabled) return <div className="adm-q off" aria-disabled="true">{body}</div>;
  return <Link to={to} className="adm-q pr">{body}</Link>;
}

export default function Admin() {
  const s = useAppState();
  const u = s.user;
  const dir = u.cargo === "diretor";
  const rooms = useLyricsRooms();
  const on = (rooms ?? []).filter((r) => r.online);
  const can = (p: string) => u.perms.includes(p);

  return (
    <main className="page with-nav adm">
      <header className="row adm-head">
        <BackButton fallback="/" />
        <div className="grow">
          <small className="adm-k">ADMINISTRAÇÃO</small>
          <h1>Admin da Base</h1>
        </div>
        <span className="adm-shield" aria-hidden="true"><IconeAdmin /></span>
      </header>

      {on.length > 0 ? (
        on.map((r) => (
          <Link key={r.id} to={`/r/${r.code}`} className="adm-lyrics pr">
            <span className="adm-lyrics-i"><Music size={22} aria-hidden="true" /></span>
            <span className="grow">
              <small><i className="adm-dot" /> BASE LYRICS LIGADO</small>
              <b>{r.name}</b>
              <em>Toque pra controlar a projeção</em>
            </span>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
        ))
      ) : (
        <Link to="/lyrics" className="adm-lyrics off pr">
          <span className="adm-lyrics-i"><Music size={22} aria-hidden="true" /></span>
          <span className="grow">
            <small>BASE LYRICS DESLIGADO</small>
            <b>Monte a ordem e cadastre músicas</b>
            <em>Sincroniza quando o computador ligar</em>
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </Link>
      )}

      <h2 className="adm-h">No sábado</h2>
      <div className="adm-grid">
        <Quadro to={on[0] ? `/r/${on[0].code}` : "/lyrics"} name="Projeção" sub="Base Lyrics · letras e telão" color="#C6F432" icon={<Music size={24} />} badge={on.length ? "LIGADO" : undefined} />
        <Quadro to="/ao-vivo" name="Painel ao vivo" sub="Envelope, enquete, aviso" color="#FF7A59" icon={<Radio size={24} />} disabled={!can("aoVivo") && !can("envelope")} />
        <Quadro to="/root" name="Base Root" sub="Quizzes no telão" color="#B69CFF" icon={<Trophy size={24} />} disabled={!can("root")} />
        <Quadro to="/checkin/admin" name="Check-in" sub="Criar QR Codes" color="#5BC0EB" icon={<MapPin size={24} />} disabled={!can("checkin")} />
      </div>

      <h2 className="adm-h">{dir ? "Gestão da Base" : "Seu grupo"}</h2>
      {dir ? (
        <div className="adm-grid three">
          <Quadro to="/admin/membros" name="Membros e cargos" color="#F5F0E6" icon={<UserCog size={24} />} />
          <Quadro to="/grupos" name="Grupos e PGs" color="#5BC0EB" icon={<Users size={24} />} />
          <Quadro to="/direcao?aba=tags" name="Tags" color="#FFD23F" icon={<Tag size={24} />} />
          <Quadro to="/direcao?aba=notificar" name="Notificações" color="#FF7A59" icon={<Bell size={24} />} />
          <Quadro to="/direcao?aba=membros" name="Relatórios" sub="Membros, app e notificações" color="#B69CFF" icon={<BarChart3 size={24} />} />
        </div>
      ) : (
        <>
          <div className="adm-grid">
            <Quadro to="/grupos" name="Meu PG" sub={u.pg || "Grupos de conversa"} color="#5BC0EB" icon={<Users size={24} />} />
          </div>
          <p className="adm-note">Membros, cargos, tags, notificações e relatórios ficam com a direção.</p>
        </>
      )}
    </main>
  );
}
