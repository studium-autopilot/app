import { useContext, useEffect, useRef } from "react";
import { EscapeKeyContext } from "./escapeKey";

/** Runs `onEscape` for Esc on a connected keyboard while `enabled` is true, as `useEscape.web.ts` does in the Windows app. */
export function useEscape(onEscape: () => void, enabled = true, field = false): void {
  const listen = useContext(EscapeKeyContext);
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => (enabled ? listen(() => latest.current(), field) : undefined), [enabled, field, listen]);
}
