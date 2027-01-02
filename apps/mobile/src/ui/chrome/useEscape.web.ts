import { useEffect, useRef } from "react";

/**
 * Runs `onEscape` when Escape is pressed anywhere in the window while `enabled` is true (the Windows app's own dialogs:
 * react-native-web's Modal hears Escape only with the focus inside it, which a click that opened it leaves outside). The key is
 * kept from the page's own listeners and its release from the Modal behind, so one Escape closes one dialog. When `enabled` is
 * false, no listener is registered so closed overlays never swallow Escape meant for an open sibling. An input method that is
 * composing keeps its Escape.
 */
export function useEscape(onEscape: () => void, enabled = true): void {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    if (!enabled) return undefined;
    const swallowRelease = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      globalThis.removeEventListener("keyup", swallowRelease, true);
    };
    const press = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      globalThis.addEventListener("keyup", swallowRelease, true);
      latest.current();
    };
    globalThis.addEventListener("keydown", press, true);
    return () => {
      globalThis.removeEventListener("keydown", press, true);
      globalThis.removeEventListener("keyup", swallowRelease, true);
    };
  }, [enabled]);
}
