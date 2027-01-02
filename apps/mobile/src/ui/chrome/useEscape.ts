import { useEffect, useRef } from "react";
import { listenHardwareKeys } from "../../native/hardwareKeys";

/**
 * Runs `onEscape` for Esc on a connected keyboard while `enabled` is true, as `useEscape.web.ts` does in the Windows app: of what
 * lies over the page, only the topmost hears it.
 */
export function useEscape(onEscape: () => void, enabled = true): void {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    if (!enabled) return undefined;
    return listenHardwareKeys({
      keys: ["Escape"],
      panel: true,
      take: (press, place) => {
        if (press.key !== "Escape" || press.repeat || place.dialog) return false;
        latest.current();
        return true;
      },
    });
  }, [enabled]);
}
