/** Desenho da logo BASE (vetor). Usado no app e nos ícones. */
export const LOGO_VIEWBOX = "0 0 1785 346";
export const LOGO_PATH =
  // B
  "M0 0H403V125L354 172L403 219V346H0ZM97 85V130H318V85ZM97 215V262H310V215Z" +
  // A
  "M476 0H854V346H757V215H542V346H447V120ZM550 85L543 130H757V85Z" +
  // S
  "M908 0H1286V85H1000V130H1306V346H888V262H1210V215H908Z" +
  // E
  "M1337 0H1782V85H1337ZM1337 130H1782V215H1337ZM1337 262H1782V346H1337Z";

interface Props {
  /** Altura em px (a largura acompanha). */
  height?: number | string;
  color?: string;
  /** Texto para leitores de tela; vazio quando a logo é só decoração. */
  label?: string;
  style?: React.CSSProperties;
}

/** Logo da Base. Pega a cor do texto em volta (creme no escuro, preto no claro). */
export function Logo({ height = 28, color = "currentColor", label = "Base", style }: Props) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      style={{ height, width: "auto", display: "block", flexShrink: 0, ...style }}
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d={LOGO_PATH} fill={color} fillRule="evenodd" />
    </svg>
  );
}
