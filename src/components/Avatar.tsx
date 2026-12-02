import { Link } from "react-router-dom";
import { usePerson } from "../data/store";
import { initials } from "../utils";

interface Props {
  ini: string;
  color: string;
  size?: number;
  image?: string;
  fontSize?: number;
  label?: string;
}

export function Avatar({ ini, color, size = 40, image, fontSize, label }: Props) {
  return (
    <span
      className="avatar"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{
        width: size,
        height: size,
        background: image ? `center / cover url(${image})` : color,
        fontSize: fontSize ?? Math.round(size * 0.32),
      }}
    >
      {image ? null : ini}
    </span>
  );
}

/**
 * Foto de perfil de uma pessoa pelo id da conta: mostra a foto atual (ou a inicial
 * na cor dela) e, com `link`, leva ao perfil público.
 */
export function PersonAvatar({ id, name, color, size = 40, fontSize, link = false }: { id?: string | null; name: string; color?: string; size?: number; fontSize?: number; link?: boolean }) {
  const p = usePerson(id && id !== "sistema" ? id : null);
  const av = <Avatar ini={initials(p?.nickname || name)} color={p?.avatarColor || color || "#C8F169"} image={p?.avatarUrl} size={size} fontSize={fontSize} />;
  if (!link || !id || id === "sistema") return av;
  return (
    <Link to={`/pessoa/${id}`} aria-label={`Perfil de ${p?.nickname || name}`} style={{ display: "inline-flex", flexShrink: 0, borderRadius: "50%" }}>
      {av}
    </Link>
  );
}
