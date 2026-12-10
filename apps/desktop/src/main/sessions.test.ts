import { describe, expect, it } from "vitest";
import { NO_DICTIONARIES_URL, START_FAILED_EXIT, setUpEverySession, startWhenSetUp, type AppSession } from "./sessions";

type RequestHandler = Parameters<AppSession["setPermissionRequestHandler"]>[0];
type CheckHandler = Parameters<AppSession["setPermissionCheckHandler"]>[0];

/**
 * A session that keeps what was set on it, as Electron's does, starting where Electron's starts on a German Windows: the
 * spellchecker on with the locale's language and Google's CDN as the dictionary address. `downloads` records the address a
 * dictionary would come from each time the languages change, as Electron starts a download then.
 */
function fakeSession() {
  const state = {
    request: null as RequestHandler,
    check: null as CheckHandler,
    url: "https://redirector.gvt1.com/edgedl/chrome/dict/",
    languages: ["de"],
    enabled: true,
    downloads: [] as string[],
  };
  const session: AppSession = {
    setPermissionRequestHandler: (handler) => void (state.request = handler),
    setPermissionCheckHandler: (handler) => void (state.check = handler),
    setSpellCheckerDictionaryDownloadURL: (url) => void (state.url = url),
    setSpellCheckerLanguages: (languages) => {
      state.languages = languages;
      for (const language of languages) state.downloads.push(`${state.url}${language}`);
    },
    setSpellCheckerEnabled: (enabled) => void (state.enabled = enabled),
  };
  return { session, state };
}

/** Electron's `app` as far as `session-created`, `ready` and the command line go; `switches` notes whether each came before ready. */
function fakeApp() {
  const listeners: ((session: AppSession) => void)[] = [];
  const switches: { name: string; value?: string; beforeReady: boolean }[] = [];
  let isReady = false;
  let resolveReady: () => void = () => undefined;
  const readyOnce = new Promise<void>((resolve) => (resolveReady = resolve));
  return {
    app: {
      commandLine: {
        appendSwitch: (name: string, value?: string) => void switches.push({ name, ...(value === undefined ? {} : { value }), beforeReady: !isReady }),
      },
      on: (_event: "session-created", listener: (session: AppSession) => void) => void listeners.push(listener),
      whenReady: () => readyOnce,
    },
    create: (session: AppSession) => listeners.forEach((listener) => listener(session)),
    ready: () => {
      isReady = true;
      resolveReady();
    },
    switches,
  };
}

/** What a page asking for a permission is told, through the handlers a session holds. */
function answers(state: ReturnType<typeof fakeSession>["state"]) {
  let decided: boolean | undefined;
  const contents = {} as Parameters<NonNullable<RequestHandler>>[0];
  state.request?.(contents, "notifications", (granted) => void (decided = granted), {} as Parameters<NonNullable<RequestHandler>>[3]);
  const checked = state.check?.(null, "notifications", "app://studium", {} as Parameters<NonNullable<CheckHandler>>[3]);
  return { decided, checked };
}

/** Three sessions set up the way main.ts does it: one made before ready, the default session at ready and one made later. */
async function threeSessions() {
  const { app, create, ready } = fakeApp();
  const early = fakeSession();
  const byDefault = fakeSession();
  const later = fakeSession();
  const done = setUpEverySession(app, () => byDefault.session);
  create(early.session);
  expect(answers(byDefault.state)).toEqual({ decided: undefined, checked: undefined });
  ready();
  await done;
  create(later.session);
  return [early, byDefault, later].map(({ state }) => state);
}

describe("every session", () => {
  it("is set up before the start: one made before ready, the default session at ready and one made later", async () => {
    for (const state of await threeSessions()) expect(answers(state)).toEqual({ decided: false, checked: false });
  });

  it("never downloads a spellcheck dictionary from Google's CDN, nor from anywhere off this PC", async () => {
    for (const state of await threeSessions()) {
      expect({ url: state.url, languages: state.languages, enabled: state.enabled }).toEqual({ url: NO_DICTIONARIES_URL, languages: [], enabled: false });
      for (const download of state.downloads) expect(download.startsWith(NO_DICTIONARIES_URL)).toBe(true);
    }
  });

  it("leaves Chromium no proxy lookup (WPAD's DHCP query and wpad DNS lookups): --no-proxy-server before ready", async () => {
    const { app, ready, switches } = fakeApp();
    const done = setUpEverySession(app, () => fakeSession().session);
    ready();
    await done;
    expect(switches).toContainEqual({ name: "no-proxy-server", beforeReady: true });
  });

  it("speaks German to Chromium whatever Windows' language, so date and time fields read TT.MM.JJJJ and 24 hours", async () => {
    const { app, ready, switches } = fakeApp();
    const done = setUpEverySession(app, () => fakeSession().session);
    ready();
    await done;
    expect(switches).toEqual([
      { name: "no-proxy-server", beforeReady: true },
      { name: "lang", value: "de-DE", beforeReady: true },
    ]);
  });

  it("points dictionary downloads at a port of this PC that Chromium refuses", () => {
    const url = new URL(NO_DICTIONARIES_URL);
    expect({ protocol: url.protocol, host: url.hostname, port: url.port, path: url.pathname }).toEqual({ protocol: "http:", host: "127.0.0.1", port: "1", path: "/" });
  });
});

describe("the start", () => {
  /** Runs `startWhenSetUp` with a default session that may throw and a start that may throw; what it logged and the exit. */
  async function run(failing: "none" | "setup" | "start") {
    const { app, ready } = fakeApp();
    const exits: number[] = [];
    const logged: unknown[] = [];
    let started = false;
    const done = startWhenSetUp(
      { ...app, exit: (code) => void exits.push(code) },
      () => {
        if (failing === "setup") throw new Error("no session");
        return fakeSession().session;
      },
      () => {
        if (failing === "start") throw new Error("no window");
        started = true;
      },
      (_message, error) => void logged.push(error),
    );
    ready();
    await done;
    return { started, exits, logged: logged.map((error) => (error as Error).message) };
  }

  it("runs once the sessions are set up, and nothing ends the app", async () => {
    expect(await run("none")).toEqual({ started: true, exits: [], logged: [] });
  });

  it("ends the app, logged, when the setup throws, instead of leaving it running with no window", async () => {
    expect(await run("setup")).toEqual({ started: false, exits: [START_FAILED_EXIT], logged: ["no session"] });
  });

  it("ends the app, logged, when the start itself throws", async () => {
    expect(await run("start")).toEqual({ started: false, exits: [START_FAILED_EXIT], logged: ["no window"] });
  });
});
