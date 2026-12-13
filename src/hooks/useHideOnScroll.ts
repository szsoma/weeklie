import { useEffect, useState } from "react";

/**
 * Returns `true` while the user has scrolled down inside the element matching
 * `selector`, and `false` again once they return to the top. Pass
 * `enabled=false` (desktop) to keep it always `false`; the effect re-runs when
 * it flips, so it attaches to the scroller once the mobile layout mounts.
 */
export function useHideOnScroll(selector: string, enabled = true): boolean {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;

    let lastTop = el.scrollTop;

    const update = () => {
      const top = el.scrollTop;
      const goingDown = top > lastTop;
      if (top <= 4) {
        setHidden(false);
      } else if (goingDown && top > 48) {
        setHidden(true);
      }
      lastTop = top;
    };

    el.addEventListener("scroll", update, { passive: true });
    return () => el.removeEventListener("scroll", update);
  }, [selector, enabled]);

  return enabled && hidden;
}
