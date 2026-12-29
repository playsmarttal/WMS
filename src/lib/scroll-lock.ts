import { useEffect } from "react";

let locks = 0;
let release: (() => void) | null = null;

/**
 * Hold the page still behind a dialog. The body is fixed in place because iOS
 * Safari still scrolls a page whose body only has overflow: hidden.
 */
function lockScroll(): () => void {
  locks += 1;
  if (locks === 1) {
    const { style } = document.body;
    const before = { position: style.position, top: style.top, width: style.width };
    const y = window.scrollY;
    style.position = "fixed";
    style.top = `-${y}px`;
    style.width = "100%";
    release = () => {
      Object.assign(style, before);
      window.scrollTo({ top: y, behavior: "instant" });
    };
  }
  return () => {
    locks -= 1;
    if (locks > 0) return;
    release?.();
    release = null;
  };
}

export function useScrollLock(active = true): void {
  useEffect(() => (active ? lockScroll() : undefined), [active]);
}
