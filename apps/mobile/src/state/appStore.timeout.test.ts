import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CENTRAL_BASE_URL } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { ALMA_HOST, ILIAS_HOST, LIMITS, MENSA_HOST, UNI_WEB_HOST, UniError, type Transport, type TransportRequest } from "@studium-autopilot/uni";
import { createCredentials } from "../native/credentials";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

/**
 * How long a pull waits when the university doesn't answer (Philip, 22.11.: "it says pulled down forever if you don't have eduvpn
 * activated"), with the transport's own limits under fake time: a host that never answers is ended by the request's limit for
 * its first answer, as `createFetchTransport` ends it on the device; a slow one answers late; a refused one fails at once. The
 * fake university answers everything else, in live mode with a stored login.
 */
const NOW = Date.UTC(2026, 10, 23, 9, 0);
const DAY = 24 * 3_600_000;
const CENTRAL_HOST = new URL(CENTRAL_BASE_URL).host;
const CENTRAL_DIR = fileURLToPath(new URL("../../../../packages/demo/data/central-v1/", import.meta.url));
// Taken before the fake timers replace it: the files are real, so the fake time waits for them between its steps.
const realTimeout = globalThis.setTimeout;
const realNow = Date.now;
const breathe = () => new Promise((resolve) => realTimeout(resolve, 0));

/**
 * The real I/O in flight: the files, page texts, central data and the demo's answers, counted as they start and end. The fake
 * time moves on only once it is 0 (`settled`). One real turn between steps stood for that, and on a busy PC the files took longer:
 * the fake time ran ahead and a pull "ended" past its 16 s.
 */
let inFlight = 0;
/** How long, in real time, `settled` waits for the I/O before it fails: a guard against a call that never ends. */
const SETTLE_MS = 30_000;
const tracked = <T>(work: Promise<T>): Promise<T> => {
  inFlight++;
  return work.finally(() => inFlight--);
};
/** `target` with each of its methods that returns a promise counted while it runs. */
const trackedAll = <T extends object>(target: T): T =>
  new Proxy(target, {
    get(object, key) {
      const value: unknown = Reflect.get(object, key);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const result: unknown = value.apply(object, args);
        return result instanceof Promise ? tracked(result) : result;
      };
    },
  });
const settled = async () => {
  const deadline = realNow() + SETTLE_MS;
  do {
    await breathe();
    if (inFlight > 0 && realNow() > deadline) throw new Error(`settled: ${inFlight} calls still in flight after ${SETTLE_MS / 1_000} s`);
  } while (inFlight > 0);
};

type Behaviour = "silent" | "slow" | "refused" | "down";

const stores: AppStoreHandle[] = [];
beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(async () => {
  vi.useRealTimers();
  while (stores.length) await stores.pop()?.close();
});

/**
 * How a host behaves this time: silent until the request's limit (its first answer's, else its whole), slow, refused, or down for
 * maintenance (503 on every request).
 */
function network(demo: Transport, hosts: Map<string, Behaviour>, slowMs: () => number): Transport {
  const ask = <T>(request: TransportRequest, send: () => Promise<T>, down: () => T): Promise<T> => {
    const host = new URL(request.url).host;
    const behaviour = hosts.get(host);
    if (behaviour === "refused") return Promise.reject(new UniError("network", { host }));
    if (behaviour === "down") return Promise.resolve(down());
    if (behaviour === "slow") return new Promise((resolve) => setTimeout(resolve, slowMs())).then(send);
    if (behaviour !== "silent") return send();
    return new Promise((_, reject) => setTimeout(() => reject(new UniError("timeout", { host })), Math.min(request.timeoutMs, request.answerTimeoutMs ?? Infinity)));
  };
  return {
    text: (request) => ask(request, () => demo.text(request), () => ({ status: 503, url: request.url, headers: {}, body: "<html>Wartung</html>" })),
    download: (request) => ask(request, () => demo.download(request), () => ({ status: 503, url: request.url, headers: {}, bytes: 0, sha256: null })),
    clearCookies: (list) => demo.clearCookies(list),
  };
}

/** The central data from the demo snapshot, behind the plain GET's own limit for a first answer when its host is silent. */
function central(hosts: Map<string, Behaviour>) {
  return async (url: string) => {
    if (hosts.get(CENTRAL_HOST) === "silent") {
      await new Promise((resolve) => setTimeout(resolve, LIMITS.firstAnswerTimeoutMs));
      throw new UniError("timeout", { host: CENTRAL_HOST });
    }
    const name = url.slice(CENTRAL_BASE_URL.length).split("?")[0] ?? "";
    return { status: 200, bytes: new Uint8Array(await tracked(readFile(join(CENTRAL_DIR, name)))) };
  };
}

/** A device with a stored login (the fake IdP accepts only the user name "demo") after its first refresh, a day later. */
async function device(user = "demo") {
  const clock = { now: () => Date.now() };
  const hosts = new Map<string, Behaviour>();
  const slow = 5_000;
  const transport = network(trackedAll(createDemoTransport({ clock })), hosts, () => slow);
  const env = createTestEnvironment();
  await createAppStore({ ...env.deps(clock), autoRefresh: false }).close();
  await createCredentials(env.secrets).save(user, "invented-pw");
  const deps = env.deps(clock);
  const pageTexts = trackedAll({ read: deps.pageTexts });
  const store = createAppStore({ ...deps, files: trackedAll(deps.files), pageTexts: pageTexts.read, transport, centralGet: central(hosts), autoRefresh: false });
  stores.push(store);
  await store.ready;
  // The first refresh on campus, then a day at home: no host has answered for five minutes.
  expect((await settle(store.actions.refresh(), 30 * 60_000, 1_000)).value).toBe(user === "demo" ? "done" : "failed");
  vi.setSystemTime(Date.now() + DAY);
  return { store, hosts };
}

/** The value and when it came (fake ms after the call, to a `stepMs`), running the fake time up to `ms`. */
async function settle<T>(work: Promise<T>, ms: number, stepMs = 100): Promise<{ value: T | undefined; at: number | null }> {
  const start = Date.now();
  let at: number | null = null;
  let value: T | undefined;
  void work.then((result) => ((value = result), (at = Date.now() - start)));
  for (let step = 0; step < ms && at === null; step += stepMs) {
    await vi.advanceTimersByTimeAsync(stepMs);
    await settled();
  }
  return { value, at };
}

describe("a pull to refresh when the university doesn't answer", () => {
  it("outside the university network: ends after the first answer's 15 s with nothing, ILIAS and Alma named, nothing locked", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "silent").set(ALMA_HOST, "silent");
    const pull = await settle(d.store.actions.refresh(), 120_000);
    // Both feeds asked at once: one wait, not one per service (it was 60 s each, one after the other).
    expect(pull.at).toBeGreaterThanOrEqual(LIMITS.firstAnswerTimeoutMs);
    expect(pull.at).toBeLessThan(LIMITS.firstAnswerTimeoutMs + 1_000);
    expect(pull.value).toBe("failed");
    const { refresh, uniLogin } = d.store.getSnapshot().connections;
    expect([refresh.running, refresh.problem, refresh.closed]).toEqual([false, "vpn-required", "both"]);
    expect(uniLogin).toMatchObject({ state: "verified", pausedUntil: null });
  });

  it("offline with the connection hanging (every host silent): the central data's 15 s, the feeds' 15 s and the probe's 10 s", async () => {
    const d = await device();
    for (const host of [CENTRAL_HOST, ILIAS_HOST, ALMA_HOST, UNI_WEB_HOST]) d.hosts.set(host, "silent");
    const pull = await settle(d.store.actions.refresh(), 120_000);
    // Belegungen and the documents are left out: without a connection they would each wait the same 25 s again.
    expect(pull.at).toBeGreaterThanOrEqual(2 * LIMITS.firstAnswerTimeoutMs + LIMITS.probeTimeoutMs);
    expect(pull.at).toBeLessThan(2 * LIMITS.firstAnswerTimeoutMs + LIMITS.probeTimeoutMs + 1_000);
    const { refresh, uniLogin } = d.store.getSnapshot().connections;
    expect([pull.value, refresh.problem, refresh.closed]).toEqual(["failed", "offline", null]);
    expect(uniLogin).toMatchObject({ state: "verified", pausedUntil: null });
  });

  it("no connection at all (refused at once): ends at once, with nothing", async () => {
    const d = await device();
    for (const host of [ILIAS_HOST, ALMA_HOST, UNI_WEB_HOST]) d.hosts.set(host, "refused");
    const pull = await settle(d.store.actions.refresh(), 120_000);
    expect(pull.at).toBeLessThan(1_000);
    expect([pull.value, d.store.getSnapshot().connections.refresh.problem]).toEqual(["failed", "offline"]);
  });

  it("a slow university (each answer after 5 s) is waited for: the refresh ends done, however long it takes", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "slow").set(ALMA_HOST, "slow");
    const pull = await settle(d.store.actions.refresh(), 30 * 60_000, 1_000);
    expect(pull.value).toBe("done");
    expect(pull.at).toBeGreaterThan(LIMITS.firstAnswerTimeoutMs);
  });

  it("one service closed, the other answering: partial, and the closed one named", async () => {
    const d = await device();
    d.hosts.set(ALMA_HOST, "silent");
    const pull = await settle(d.store.actions.refresh(), 120_000);
    expect(pull.value).toBe("partial");
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ problem: "vpn-required", closed: "alma" });
  });

  it("a pull while a refresh runs joins it and gets its outcome", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "silent").set(ALMA_HOST, "silent");
    const first = d.store.actions.refresh();
    const second = d.store.actions.refresh();
    const [a, b] = await Promise.all([settle(first, 120_000), settle(second, 120_000)]);
    expect([a.value, b.value]).toEqual(["failed", "failed"]);
  });

  it("the documents alone (Studium, a module page) end the same way, and a working refresh is done", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "silent");
    const documents = await settle(d.store.actions.refresh("documents"), 120_000);
    expect([documents.value, documents.at !== null && documents.at < LIMITS.firstAnswerTimeoutMs + 1_000]).toEqual(["failed", true]);
    d.hosts.clear();
    expect((await settle(d.store.actions.refresh(), 120_000)).value).toBe("done");
  });

  it("the Mensa: a plan that doesn't come is failed after 15 s, the last plan kept; a pull joining a fetch gets its outcome", async () => {
    const d = await device();
    expect((await settle(d.store.actions.loadMensa(undefined, true), 60_000)).value).toBe("done");
    const plan = d.store.getSnapshot().mensa.plans;
    vi.setSystemTime(Date.now() + DAY / 4);
    d.hosts.set(MENSA_HOST, "silent");
    const [open, pull] = [d.store.actions.loadMensa(), d.store.actions.loadMensa(undefined, true)];
    const [a, b] = await Promise.all([settle(open, 60_000), settle(pull, 60_000)]);
    expect([a.value, b.value]).toEqual(["failed", "failed"]);
    expect(b.at).toBeLessThan(LIMITS.firstAnswerTimeoutMs + 1_000);
    expect(Object.keys(d.store.getSnapshot().mensa.plans)).toEqual(Object.keys(plan));
  });
});

describe("a pull whose answers all fail is failed too, not partial", () => {
  it("ILIAS in maintenance (503 on every page): Studium's pull of the documents alone", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "down");
    const pull = await settle(d.store.actions.refresh("documents"), 120_000);
    expect([pull.value, d.store.getSnapshot().connections.refresh.problem]).toEqual(["failed", "server"]);
  });

  it("ILIAS and Alma in maintenance, or ILIAS in maintenance and Alma closed: Heute's pull", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "down").set(ALMA_HOST, "down");
    expect((await settle(d.store.actions.refresh(), 120_000)).value).toBe("failed");
    d.hosts.set(ALMA_HOST, "silent");
    expect((await settle(d.store.actions.refresh(), 120_000)).value).toBe("failed");
  });

  it("a password the IdP rejected: the documents' pull is failed, the login stays rejected", async () => {
    const d = await device("student");
    const pull = await settle(d.store.actions.refresh("documents"), 120_000);
    const { refresh, uniLogin } = d.store.getSnapshot().connections;
    expect([pull.value, refresh.problem, uniLogin.state]).toEqual(["failed", "login-rejected", "rejected"]);
  });

  it("ILIAS in maintenance while Alma answers: partial, as something came", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "down");
    const pull = await settle(d.store.actions.refresh(), 120_000);
    expect([pull.value, d.store.getSnapshot().connections.refresh.problem]).toEqual(["partial", "server"]);
  });
});

/** When the running refresh first said it reached ILIAS or Alma (fake ms after `start`), recorded from the store's snapshots. */
function connectedAt(store: AppStoreHandle, start: number): () => number | null {
  let at: number | null = null;
  store.subscribe(() => {
    const { running, connected } = store.getSnapshot().connections.refresh;
    if (at === null && running && connected) at = Date.now() - start;
  });
  return () => at;
}

describe("the pull's spinner gives way once ILIAS or Alma answered (Philip, 24.11.: it stayed through a whole catch-up)", () => {
  it("a slow university: the refresh says it reached them long before it ends, and ends done with the student watching", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "slow").set(ALMA_HOST, "slow");
    const reached = connectedAt(d.store, Date.now());
    const pull = await settle(d.store.actions.refresh(), 30 * 60_000, 1_000);
    expect(pull.value).toBe("done");
    expect(reached()).not.toBeNull();
    // The spinner's part is the first answers; the rest of the run (Belegungen, the documents' pages) is the note's.
    expect((pull.at ?? 0) - (reached() ?? Infinity)).toBeGreaterThan(3 * 5_000);
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ running: false, watched: true, outcome: "done" });
  });

  it("the documents alone: reached with ILIAS's first page (the memberships), not when the sync ends", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "slow");
    const reached = connectedAt(d.store, Date.now());
    const pull = await settle(d.store.actions.refresh("documents"), 30 * 60_000, 1_000);
    expect(pull.value).toBe("done");
    expect((pull.at ?? 0) - (reached() ?? Infinity)).toBeGreaterThan(5_000);
  });

  it("outside the university network it never says so: the pull's cross, and the run's words for the note", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "silent").set(ALMA_HOST, "silent");
    const reached = connectedAt(d.store, Date.now());
    expect((await settle(d.store.actions.refresh(), 120_000)).value).toBe("failed");
    expect(reached()).toBeNull();
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ watched: true, outcome: "failed", problem: "vpn-required", closed: "both" });
  });

  it("a refresh that started on its own (here the first start's) is not watched, until a pull joins it", async () => {
    const d = await device();
    d.hosts.set(ILIAS_HOST, "slow").set(ALMA_HOST, "slow");
    await d.store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    // Inside the first slow answer: running, the app's own.
    await settle(new Promise(() => undefined), 1_000);
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ running: true, watched: false, outcome: null });
    const pull = d.store.actions.refresh();
    await settle(new Promise(() => undefined), 100);
    expect(d.store.getSnapshot().connections.refresh.watched).toBe(true);
    await settle(pull, 30 * 60_000, 1_000);
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ running: false, watched: true });
  });
});
