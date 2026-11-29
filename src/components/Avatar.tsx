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
