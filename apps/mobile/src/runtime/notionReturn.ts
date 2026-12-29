/**
 * The way back from Notion's page in the browser (`studiumautopilot://notion?…`): held until Einstellungen › Notion takes it.
 * That page is usually still open, and then nothing else happens; where iOS ended the app meanwhile, or the student went
 * elsewhere, the link opens it.
 */
import type { NotionReturn } from "@studium-autopilot/notion";
import { useSyncExternalStore } from "react";

export const NOTION_PAGE = "/einstellungen/notion";

let held: NotionReturn | null = null;
let open = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export function holdNotionReturn(back: NotionReturn): void {
  held = back;
  tell();
}

/** The answer, once. */
export function takeNotionReturn(): NotionReturn | null {
  const back = held;
  held = null;
  if (back) tell();
  return back;
}

/** Einstellungen › Notion is on the screen with no other page over it, until the returned function runs. */
export function notionPageOpen(): () => void {
  open++;
  return () => void open--;
}
export const isNotionPageOpen = (): boolean => open > 0;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useNotionReturn = (): NotionReturn | null =>
  useSyncExternalStore(
    subscribe,
    () => held,
    () => null,
  );
