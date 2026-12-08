import { useEffect } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";

interface Props {
  title: string;
  text: string;
  bg: string;
  href?: string;
  onClose: () => void;
}

export function StoryViewer({ title, text, bg, href, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const t = setTimeout(onClose, 7000);
    return () => {
      document.removeEventListener("keydown", onKey);
      clearTimeout(t);
    };
  }, [onClose]);

  return (
    <div className="story-view" role="dialog" aria-modal="true" aria-label={`Story: ${title}`}>
      <div>
        <div style={{ height: 3, borderRadius: 2, background: "var(--line)", overflow: "hidden" }}>
          <div style={{ height: "100%", background: "var(--text)", transformOrigin: "left", animation: "story 7s linear forwards" }} />
        </div>
        <style>{"@keyframes story { from { transform: scaleX(0) } to { transform: none } }"}</style>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
          <button type="button" className="icon-btn" aria-label="Fechar story" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div
          style={{
            flex: 1, margin: "16px 0", borderRadius: 24, background: bg, color: "var(--on-lime)",
            padding: 28, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 12,
          }}
        >
          <div className="title-xl" style={{ fontSize: 40 }}>{title}</div>
          <p style={{ margin: 0, fontSize: 18, fontWeight: 600, lineHeight: 1.4 }}>{text}</p>
        </div>
        {href && (
          <Link to={href} className="pill lime" onClick={onClose}>Ver mais</Link>
        )}
      </div>
    </div>
  );
}
