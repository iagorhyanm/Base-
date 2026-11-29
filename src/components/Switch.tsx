interface Props {
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
  inline?: boolean;
  trackFirst?: boolean;
}

export function Switch({ checked, onChange, children, inline, trackFirst }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`switch${inline ? " inline" : ""}`}
      onClick={() => onChange(!checked)}
    >
      {trackFirst && <span className="track" aria-hidden="true" />}
      <span>{children}</span>
      {!trackFirst && <span className="track" aria-hidden="true" />}
    </button>
  );
}
