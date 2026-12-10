import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport, type DemoNetwork } from "@studium-autopilot/demo";
import { UNI_WEB_HOST, UniError, type Transport } from "@studium-autopilot/uni";
import { createCredentials } from "../native/credentials";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import type { FileRow, FolderContents } from "./documents";
import type { AppSnapshot } from "./store";

/**
 * The app outside the university network without eduVPN (since 13.11.2026): ILIAS and Alma time out, the university's website
 * answers. The fake university stands in for both, in live mode with a stored login, so every step runs as on a device.
 */
const DAY = 24 * 3_600_000;
const ILIAS_HOST = "ovidius.uni-tuebingen.de";
const ALMA_HOST = "alma.uni-tuebingen.de";

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

interface Device {
  env: TestEnvironment;
  store: AppStoreHandle;
  clock: Clock & { advance(ms: number): void };
  /** Where the device is; "open" on campus or on eduVPN. */
  place: { now: DemoNetwork };
  /** Hosts that never answer wherever the device is: one service closed (or hanging) while the other answers. */
  silent: Set<string>;
  /** Hosts of the requests sent, in order. */
  hosts: string[];
  /** The same app opened again on this device, as after a restart. */
  reopen(): Promise<AppStoreHandle>;
}

/** A device whose transport records each request's host, with the fake university behind it. */
async function device(login: "stored" | "none" = "stored"): Promise<Device> {
  let now = Date.UTC(2026, 10, 16, 9, 0);
  const clock = { now: () => now, advance: (ms: number) => void (now += ms) };
  const place = { now: "open" as DemoNetwork };
  const silent = new Set<string>();
  const hosts: string[] = [];
  const demo = createDemoTransport({ clock, network: () => place.now });
  // A silent host times out at once, as the demo's closed ones do.
  const ask = <T>(url: string, send: () => Promise<T>): Promise<T> => {
    const host = new URL(url).host;
    hosts.push(host);
    return silent.has(host) ? Promise.reject(new UniError("timeout", { host })) : send();
  };
  const transport: Transport = {
    text: (request) => ask(request.url, () => demo.text(request)),
    download: (request) => ask(request.url, () => demo.download(request)),
    clearCookies: (list) => demo.clearCookies(list),
  };
  const env = createTestEnvironment();
  await createAppStore({ ...env.deps(clock), autoRefresh: false }).close();
  // The fake university's IdP takes user name "demo"; stored like this, the app is in live mode, not the demo.
  if (login === "stored") await createCredentials(env.secrets).save("demo", "invented-pw");
  const open = () => {
    const store = createAppStore({ ...env.deps(clock), transport, autoRefresh: false });
    stores.push(store);
    return store;
  };
  const store = open();
  const reopen = async () => {
    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const again = open();
    await again.ready;
    return again;
  };
  return { env, store, clock, place, silent, hosts, reopen };
}

const count = (hosts: readonly string[], host: string) => hosts.filter((h) => h === host).length;

function firstFile(snapshot: AppSnapshot): FileRow | undefined {
  const visit = (contents: FolderContents | null): FileRow | undefined =>
    contents ? (contents.files[0] ?? contents.folders.map((folder) => visit(snapshot.documents.folder(folder.id))).find(Boolean)) : undefined;
  return snapshot.documents.modules.map((module) => visit(snapshot.documents.folder(module.id))).find(Boolean);
}

describe("outside the university network", () => {
  it("ends the refresh with the eduVPN problem, keeps the data and asks the closed services once each", async () => {
    const d = await device();
    await d.store.actions.refresh();
    const before = d.store.getSnapshot();
    expect(before.documents.modules.length).toBeGreaterThan(0);
    expect(before.connections.uniLogin.state).toBe("verified");

    d.place.now = "outside";
    // A day later: Alma's Belegungen are due again, so the refresh would read them.
    d.clock.advance(DAY);
    d.hosts.length = 0;
    await d.store.actions.refresh();
    const after = d.store.getSnapshot();
    // The central data failed too (offline in tests): the specific cause wins.
    expect(after.connections.refresh.problem).toBe("vpn-required");
    expect(after.connections.refreshRuns[0]?.problem).toBe("vpn-required");
    expect([after.connections.refresh.closed, after.connections.refreshRuns[0]?.closed]).toEqual(["both", "both"]);
    // Nothing locked or paused; ILIAS's and Alma's data as they were.
    expect(after.connections.uniLogin).toMatchObject({ state: "verified", pausedUntil: null });
    expect(after.documents.modules).toEqual(before.documents.modules);
    expect(after.study.events.length).toBe(before.study.events.length);
    // The Alma timetable and the ILIAS calendar timed out once each; Belegungen and the documents were left out; one probe.
    expect([count(d.hosts, ALMA_HOST), count(d.hosts, ILIAS_HOST), count(d.hosts, UNI_WEB_HOST)]).toEqual([1, 1, 1]);
  });

  it("names ILIAS alone when only ILIAS timed out: Alma's steps ran, the documents were left out", async () => {
    const d = await device();
    await d.store.actions.refresh();
    d.silent.add(ILIAS_HOST);
    d.clock.advance(DAY);
    d.hosts.length = 0;
    await d.store.actions.refresh();
    const { refresh, refreshRuns } = d.store.getSnapshot().connections;
    expect([refresh.problem, refresh.closed, refreshRuns[0]?.closed]).toEqual(["vpn-required", "ilias", "ilias"]);
    // The timetable and Belegungen came from Alma; ILIAS was asked once (its calendar), the website once.
    expect(count(d.hosts, ALMA_HOST)).toBeGreaterThan(1);
    expect([count(d.hosts, ILIAS_HOST), count(d.hosts, UNI_WEB_HOST)]).toEqual([1, 1]);
  });

  it("names Alma alone when only Alma timed out, and keeps naming it after a restart", async () => {
    const d = await device();
    await d.store.actions.refresh();
    d.silent.add(ALMA_HOST);
    d.clock.advance(DAY);
    d.hosts.length = 0;
    await d.store.actions.refresh();
    const { refresh, refreshRuns } = d.store.getSnapshot().connections;
    expect([refresh.problem, refresh.closed, refreshRuns[0]?.closed]).toEqual(["vpn-required", "alma", "alma"]);
    // Belegungen were left out after the timetable; ILIAS's calendar and documents ran.
    expect(count(d.hosts, ALMA_HOST)).toBe(1);
    expect(count(d.hosts, ILIAS_HOST)).toBeGreaterThan(1);

    const again = await d.reopen();
    expect(again.getSnapshot().connections.refresh).toMatchObject({ problem: "vpn-required", closed: "alma" });
  });

  it("names both after a tap download finds ILIAS closed too, and nothing once the problem is another", async () => {
    const d = await device();
    await d.store.actions.refresh();
    const file = firstFile(d.store.getSnapshot());
    d.silent.add(ALMA_HOST);
    await d.store.actions.refresh();
    expect(d.store.getSnapshot().connections.refresh.closed).toBe("alma");
    d.silent.add(ILIAS_HOST);
    expect(await d.store.actions.downloadDocument(file?.id ?? "")).toBe("vpn-required");
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ problem: "vpn-required", closed: "both" });

    d.silent.clear();
    d.place.now = "offline";
    // Past the five minutes the website's last answer is reused for.
    d.clock.advance(DAY);
    await d.store.actions.refresh();
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ problem: "offline", closed: null });
  });

  it("refreshes the documents alone (Studium, a module page) with one request and the same problem", async () => {
    const d = await device();
    await d.store.actions.refresh();
    d.place.now = "outside";
    d.hosts.length = 0;
    await d.store.actions.refresh("documents");
    // Only ILIAS was asked, so only ILIAS is named.
    expect(d.store.getSnapshot().connections.refresh).toMatchObject({ problem: "vpn-required", closed: "ilias" });
    expect(d.hosts).toEqual([ILIAS_HOST, UNI_WEB_HOST]);
  });

  // Review 21.11. (E2-1): after a full refresh found both closed, a module page's Aktualisieren left only "ILIAS ist …" on
  // every page, Anmeldungen and Prüfungen included, though Alma was never asked again.
  it("keeps Alma named after a refresh of the documents alone, which doesn't ask Alma", async () => {
    const d = await device();
    await d.store.actions.refresh();
    d.place.now = "outside";
    d.clock.advance(DAY);
    await d.store.actions.refresh();
    expect(d.store.getSnapshot().connections.refresh.closed).toBe("both");
    d.hosts.length = 0;
    await d.store.actions.refresh("documents");
    const { refresh, refreshRuns } = d.store.getSnapshot().connections;
    expect([refresh.problem, refresh.closed, refreshRuns[0]?.closed]).toEqual(["vpn-required", "both", "both"]);
    expect(count(d.hosts, ALMA_HOST)).toBe(0);
  });

  it("says so after a tap download, and works again once eduVPN is on", async () => {
    const d = await device();
    await d.store.actions.refresh();
    const file = firstFile(d.store.getSnapshot());
    expect(file).toBeDefined();
    d.place.now = "outside";
    expect(await d.store.actions.downloadDocument(file?.id ?? "")).toBe("vpn-required");
    expect(d.store.getSnapshot().connections.refresh.problem).toBe("vpn-required");

    d.place.now = "open";
    await d.store.actions.refresh();
    expect(d.store.getSnapshot().connections.refresh.problem).not.toBe("vpn-required");
  });

  it("keeps the offline wording when the website is silent too", async () => {
    const d = await device();
    await d.store.actions.refresh();
    d.place.now = "offline";
    await d.store.actions.refresh();
    expect(d.store.getSnapshot().connections.refresh.problem).toBe("offline");
  });

  it("answers a new Uni-Login with the eduVPN kind, stores nothing and locks nothing", async () => {
    const d = await device("none");
    d.place.now = "outside";
    expect(await d.store.actions.saveUniLogin("zxabc01", "invented-pw")).toBe("vpn-required");
    expect(d.store.getSnapshot().connections.uniLogin).toMatchObject({ state: "none", stored: false });
    expect(await d.env.secrets.get("uni.password")).toBeNull();
    // Only ILIAS's start page was asked, and the website once: no password went anywhere.
    expect(d.hosts).toEqual([ILIAS_HOST, UNI_WEB_HOST]);
  });
});
