/**
 * Test helper: a scripted university behind a fake `fetch`, under the main process's real gate (packages/uni's fetch transport,
 * cookie jar, sessions), recording every hop it receives so tests can assert what reached which host. Pages are invented or the
 * public fixtures of packages/uni (`fixtures/ilias-login`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Clock } from "@studium-autopilot/core";
import {
  INITIAL_LOGIN_STATE,
  createSession,
  createThrottle,
  type FetchLike,
  type LoginState,
  type Session,
  type SessionStore,
  type Transport,
} from "@studium-autopilot/uni";
import { createUniGate, type UniGate } from "../gate";
import { createLoginWatch, type LoginWatch } from "../loginWatch";

const FIXTURES = fileURLToPath(new URL("../../../../../../packages/uni/fixtures/ilias-login/", import.meta.url));
export const IDP_FORM = readFileSync(join(FIXTURES, "idp-form.html"), "utf8");
export const SAML_FORM = readFileSync(join(FIXTURES, "saml-post.html"), "utf8");
export const IDP_REJECTED = IDP_FORM.replace(
  "<form",
  '<p class="form-error">The password you entered was incorrect.</p><form',
);
export const DASHBOARD =
  '<html><body><ul class="il-maincontrols-metabar"><li><a href="ilias.php">Dashboard</a></li></ul></body></html>';
export const UNKNOWN_PAGE = "<html><body><p>Wartungsarbeiten</p></body></html>";

export const ILIAS = "https://ovidius.uni-tuebingen.de";
export const IDP = "https://idp.uni-tuebingen.de";
export const SSO = `${IDP}/idp/profile/SAML2/Redirect/SSO`;
export const SECRET = "Sentinel-Geheim-4711";
export const PLACEHOLDER = "sa-stored-password-test0123456789abcdef";

export interface Hop {
  url: string;
  method: string;
  body: string | null;
  redirect: string;
  /** The Cookie header, "" without one. */
  cookie: string;
}

export interface Reply {
  status?: number;
  body?: string;
  location?: string;
  setCookie?: string;
}

export type Route = (hop: Hop) => Reply;

const page = (body: string): Reply => ({ body });
export const html = page;
export const redirect = (location: string, status = 302): Reply => ({ status, location });

/** A fake `fetch` answering by "METHOD host/path"; anything unknown is a 404. */
export function fakeFetch(routes: Record<string, Route | Reply>, hops: Hop[]): FetchLike {
  return async (url, init) => {
    hops.push({
      url,
      method: init.method,
      body: init.body,
      redirect: init.redirect,
      cookie: init.headers.cookie ?? "",
    });
    const { host, pathname } = new URL(url);
    const route = routes[`${init.method} ${host}${pathname}`];
    const reply =
      typeof route === "function" ? route(hops[hops.length - 1] as Hop) : (route ?? { status: 404, body: "" });
    const headers = new Headers({ "content-type": "text/html; charset=utf-8" });
    if (reply.location) headers.set("location", reply.location);
    if (reply.setCookie) headers.append("set-cookie", reply.setCookie);
    return new Response(reply.body ?? "", { status: reply.status ?? 200, headers }) as unknown as Awaited<
      ReturnType<FetchLike>
    >;
  };
}

/** The happy Shibboleth login; `afterPassword` answers the password POST. */
export function shibbolethRoutes(afterPassword: Route | Reply): Record<string, Route | Reply> {
  return {
    "GET ovidius.uni-tuebingen.de/shib_login.php": redirect(`${SSO}?execution=e1s1`),
    "GET idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO": html(IDP_FORM),
    "POST idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO": afterPassword,
    "POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST": redirect(
      `${ILIAS}/ilias.php?baseClass=ilDashboardGUI&cmd=show`,
    ),
    "GET ovidius.uni-tuebingen.de/ilias.php": html(DASHBOARD),
  };
}

export function fakeClock(start = Date.UTC(2026, 10, 30, 9)): Clock & { advance(ms: number): void } {
  let now = start;
  return { now: () => now, advance: (ms) => void (now += ms) };
}

export interface Rig {
  gate: UniGate;
  watch: LoginWatch;
  hops: Hop[];
  clock: ReturnType<typeof fakeClock>;
  saved: () => LoginState;
  /** What the renderer has: a transport over the gate (as the bridge gives it), and an ILIAS session on top. */
  renderer: { transport: Transport; session: (service: "ilias" | "alma") => Session };
}

/** The vault's part the gate keeps the ILIAS session in; pass one to two rigs for a restart of the app. */
export function sessionVault(): SessionStore {
  const values = new Map<string, string>();
  return {
    get: async (key) => values.get(key) ?? null,
    set: async (key, value) => void values.set(key, value),
    delete: async (key) => void values.delete(key),
  };
}

export function rig(
  routes: Record<string, Route | Reply>,
  stored: string | null = SECRET,
  sessionStore: SessionStore = sessionVault(),
): Rig {
  const hops: Hop[] = [];
  const clock = fakeClock();
  const sleep = async (ms: number) => clock.advance(ms);
  let state: LoginState = INITIAL_LOGIN_STATE;
  const watch = createLoginWatch({
    store: { load: async () => state, save: async (next) => void (state = next) },
    clock,
  });
  const gate = createUniGate({
    fetch: fakeFetch(routes, hops),
    clock,
    sleep,
    userAgent: "test",
    openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
    sessionStore,
    placeholder: PLACEHOLDER,
    readStoredPassword: async () => stored,
    watch,
  });
  const transport: Transport = {
    text: ({ signal, ...request }) => gate.text(request, signal),
    download: ({ signal, ...request }) => gate.download(request, signal),
    clearCookies: (hosts) => gate.clearCookies(hosts),
  };
  const session = (service: "ilias" | "alma") =>
    createSession({
      service,
      transport,
      throttle: createThrottle({ parallel: 2, spacingMs: 0 }, { clock, sleep }),
      userAgent: "renderer",
    });
  return { gate, watch, hops, clock, saved: () => state, renderer: { transport, session } };
}

/** A GET as the renderer's session would send it. */
export const get = (url: string) => ({
  url,
  method: "GET" as const,
  headers: {},
  body: null,
  redirect: "follow" as const,
  timeoutMs: 60_000,
  maxBytes: 1_000_000,
});

/** A form POST as the renderer's session would send it. */
export const post = (url: string, body: string, redirectMode: "follow" | "manual" = "manual") => ({
  ...get(url),
  method: "POST" as const,
  body,
  redirect: redirectMode,
});
