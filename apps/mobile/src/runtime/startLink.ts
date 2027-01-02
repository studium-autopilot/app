/**
 * A page asked for from outside on Android: a link (`studiumautopilot://studium/B180`), also a tapped notification's, which opens
 * its page as such a link (plugins/android/notifications/NotificationTap.kt). At start, until the store has read whether the
 * student is set up, the router's guards send every page but Heute to the first start and back, and the page was lost (R2-3);
 * while the app runs, the router's own way to it closed an open sheet (A8-2). So the link is held here, and the root layout pushes
 * it once the store and the root navigator are ready (`app/_layout.tsx`). One at a time: a newer one replaces one not opened yet.
 */
import { useSyncExternalStore } from "react";
import { deepLinkStack } from "./pages";

/** A held link: its route, and whether it reached the app while the student saw its pages (else it started the app). */
interface HeldLink {
  route: string;
  running: boolean;
}

let held: HeldLink | null = null;
// Whether the student has seen the app's pages since its process started. A tap after Android ended the process reaches the
// router as a link to the running app (Android hands it the restored activity's old link as the start one), so the router's own
// flag can't tell a start from a running app; this can.
let shown = false;
const listeners = new Set<() => void>();

/** A link's route: `studiumautopilot://studium/B180`, `studiumautopilot:///studium/B180` and `/studium/B180` alike. */
export function routeOfLink(link: string): string {
  return link.replace(/^[a-z][\w+.-]*:\/\//i, "/").replace(/^\/+/, "/");
}

let started = false;

/**
 * The link a start on Android is for. After Android ended the process it brings the old activity back and hands it the tapped link
 * before JavaScript listens, while the router still asks for the link that activity was made with: a tap on a widget opened Heute,
 * or the page of an earlier tap. expo-linking keeps the newest one (`newest`). Only for the process's first start: later it may be
 * one the student has long opened, and the app icon would open it again.
 */
export function linkOfStart(link: string, newest: string | null): string {
  const first = !started;
  started = true;
  return first ? (newest ?? link) : link;
}

export function holdStartLink(link: string): void {
  held = { route: routeOfLink(link), running: shown };
  for (const listener of listeners) listener();
}

/** The root layout tells when the student sees the app's pages: the store has loaded and the student is set up. */
export function startLinkShown(): void {
  shown = true;
}

/** The root navigator as far as a held link needs it: its state, which has a key once it has rendered (`useRootNavigationState`). */
export interface RootNavigator {
  key?: string;
}

/**
 * The pages to push for the held link, once, and only when the root navigator has its state: before, `router.push` throws
 * ("unavailable before the first render"), the start's page was lost and the app stayed white (A8-1). Until then it stays held,
 * and the next call after the navigator has its state takes it; after that, null until another is held. A link that started the
 * app, or came before its pages showed, opens as a launch route does, a detail over its page (Back leads to the page); one that
 * came while the student saw the app's pages opens only its own page, so Back returns to where the student was (A8-2).
 */
export function takeStartLink(navigator: RootNavigator | undefined): string[] | null {
  if (!navigator?.key || held === null) return null;
  const { route, running } = held;
  held = null;
  return running ? [route] : deepLinkStack(route);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The held link as React state, so the root layout opens one that arrives after its first render too. */
export function useStartLink(): HeldLink | null {
  return useSyncExternalStore(
    subscribe,
    () => held,
    () => null,
  );
}
