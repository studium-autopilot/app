/**
 * The ILIAS session across app starts: ILIAS's own cookies in the device's secret store (the Keychain; on Windows the main
 * process's vault), so a cold start goes on in the session ILIAS still accepts instead of logging in again. One that ILIAS ended
 * reads as its login page and logs in as without it.
 *
 * Only the ILIAS host's own cookies: the IdP's would open every service of the university, so it stays in memory, as Alma's do.
 * Clearing ILIAS's cookies (signing out, another account, a reset, a new install) deletes the stored ones too.
 */
import type { Clock } from "@studium-autopilot/core";
import { ILIAS_HOST } from "../config";
import type { CookieJar, HostCookie } from "./cookieJar";

/** The secret store's item. The Windows app's page can't name it (`MAIN_PROCESS_SECRET` in packages/bridge). */
export const ILIAS_SESSION_SECRET = "uni.session";

/** What this file uses of the app's `SecretStore`. */
export interface SessionStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface KeptSession {
  /** Resolves once the stored cookies are in the jar; every request waits for it. Never rejects: unreadable means none. */
  ready(): Promise<void>;
  /** The jar took cookies from an answer: stores them when ILIAS's changed. A store that refuses only costs the next login. */
  changed(): void;
  /** Clears the jar for these hosts, and the stored cookies when ILIAS is one of them; rejects when they couldn't be deleted. */
  clear(hosts: readonly string[]): Promise<void>;
}

function isHostCookie(value: unknown): value is HostCookie {
  if (typeof value !== "object" || value === null) return false;
  const cookie = value as Record<keyof HostCookie, unknown>;
  return (
    typeof cookie.name === "string" &&
    typeof cookie.value === "string" &&
    typeof cookie.path === "string" &&
    typeof cookie.secure === "boolean" &&
    (cookie.expiresAt === null || typeof cookie.expiresAt === "number")
  );
}

function readCookies(text: string | null): HostCookie[] {
  if (text === null) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed.filter(isHostCookie) : [];
  } catch {
    return [];
  }
}

/** Without the expiry, which a server may move with every answer: that alone is not worth a write to the Keychain. */
const signature = (cookies: readonly HostCookie[]): string =>
  JSON.stringify(cookies.map(({ name, value, path }) => [name, value, path]));

export function createKeptSession(deps: { jar: CookieJar; store: SessionStore; clock: Clock }): KeptSession {
  const { jar, store, clock } = deps;
  let loading: Promise<void> | null = null;
  /** The signature of what the store holds; null when unknown (it couldn't be read or written). */
  let stored: string | null = null;
  // One change of the store at a time, so a write from before a clear can't land after it.
  let writing: Promise<void> = Promise.resolve();

  const load = async (): Promise<void> => {
    try {
      const cookies = readCookies(await store.get(ILIAS_SESSION_SECRET));
      jar.restore(ILIAS_HOST, cookies);
      stored = signature(cookies);
    } catch {
      stored = null;
    }
  };
  const ready = (): Promise<void> => (loading ??= load());

  const write = async (): Promise<void> => {
    // Read here, not when it was asked for: several changes in a row become one write of the last.
    const cookies = jar.cookiesOf(ILIAS_HOST, clock.now());
    const next = signature(cookies);
    if (next === stored) return;
    try {
      if (cookies.length) await store.set(ILIAS_SESSION_SECRET, JSON.stringify(cookies));
      else await store.delete(ILIAS_SESSION_SECRET);
      stored = next;
    } catch {
      stored = null;
    }
  };

  return {
    ready,
    changed() {
      writing = writing.then(write);
    },
    async clear(hosts) {
      await ready();
      jar.clear(hosts);
      if (!hosts.includes(ILIAS_HOST)) return;
      const deleted = writing.then(async () => {
        stored = null;
        await store.delete(ILIAS_SESSION_SECRET);
      });
      writing = deleted.catch(() => undefined);
      await deleted;
    },
  };
}
