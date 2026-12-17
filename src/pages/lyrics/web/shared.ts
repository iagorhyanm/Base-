import { useLayoutEffect } from "react";
import type { Snapshot } from "../../../../lyrics/renderer/src/types";

export const CHANNEL = "base-lyrics-telao";
export type TelaoMsg = { type: "snap"; snap: Snapshot } | { type: "hello" } | { type: "key"; key: string };

/**
 * O CSS do programa (lyrics.css) mexe no :root e no body. No app, ele só vale
 * enquanto a tela do Base Lyrics está aberta: entra ao montar e sai ao desmontar.
 */
export function useScopedCss(css: string, bodyClass?: string) {
  useLayoutEffect(() => {
    const el = document.createElement("style");
    el.dataset.baseLyrics = "";
    el.textContent = css;
    document.head.appendChild(el);
    if (bodyClass) document.body.classList.add(bodyClass);
    return () => {
      el.remove();
      if (bodyClass) document.body.classList.remove(bodyClass);
    };
  }, [css, bodyClass]);
}
