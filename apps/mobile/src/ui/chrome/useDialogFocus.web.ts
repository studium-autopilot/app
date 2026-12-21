import { useEffect, type ComponentRef, type RefObject } from "react";
import type { View } from "react-native";
import type { DialogFocusOptions } from "./useDialogFocus";

const FOCUSABLE =
  'button:not([disabled]), [role="button"]:not([aria-disabled="true"]), [href], [tabindex]:not([tabindex="-1"])';

function focusablesIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.tabIndex >= 0);
}

/**
 * Web/Windows modal dialog focus management: moves keyboard focus into `containerRef` on open (preferring the active/selected
 * item), traps `Tab` / `Shift+Tab` inside the dialog, optionally moves focus with Arrow/Home/End keys, and restores focus to
 * `returnFocusRef` (or the previously focused element) on close.
 */
export function useDialogFocus(
  containerRef: RefObject<ComponentRef<typeof View> | null>,
  { open, returnFocusRef, arrowNavigation = false }: DialogFocusOptions,
): void {
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const prior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const trigger = returnFocusRef?.current as unknown as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      const root = containerRef.current as unknown as HTMLElement | null;
      if (!root || typeof root.querySelectorAll !== "function") return;
      const items = focusablesIn(root);
      const preferred = items.find(
        (el) => el.getAttribute("aria-pressed") === "true" || el.getAttribute("aria-selected") === "true",
      );
      (preferred ?? items[0])?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      const root = containerRef.current as unknown as HTMLElement | null;
      if (!root || typeof root.querySelectorAll !== "function") return;
      const items = focusablesIn(root);
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === "Tab") {
        event.preventDefault();
        const next = event.shiftKey
          ? idx <= 0
            ? items.length - 1
            : idx - 1
          : idx < 0 || idx >= items.length - 1
            ? 0
            : idx + 1;
        items[next]?.focus();
        return;
      }
      if (!arrowNavigation) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        items[idx < 0 || idx >= items.length - 1 ? 0 : idx + 1]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        items[idx <= 0 ? items.length - 1 : idx - 1]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        items[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        items[items.length - 1]?.focus();
      }
    };
    globalThis.addEventListener("keydown", onKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      globalThis.removeEventListener("keydown", onKeyDown, true);
      const restore = trigger && typeof trigger.focus === "function" ? trigger : prior;
      if (restore && restore.isConnected) restore.focus();
    };
  }, [arrowNavigation, containerRef, open, returnFocusRef]);
}
