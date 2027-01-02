import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { ALMA_PATHS, hostOf, parseUrl, UniError, type Transport, type TransportRequest } from "@studium-autopilot/uni";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { until } from "../state/testing/until";
import { createTestEnvironment } from "./testing/nodeDeps";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const ECOBA = { prefill: { programme: "ecoba-po2023" }, semester: 3 };
const STUDY = ALMA_PATHS.studyService.split("?")[0];

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** A store before its first start, at the fake university, which takes the account "zxabc01"; `answer` may fail a request. */
async function firstStart(answer: (request: TransportRequest) => void | Promise<void> = () => undefined) {
  const university = createDemoTransport({ clock: MONDAY });
  const sent: TransportRequest[] = [];
  const transport: Transport = {
    async text(request) {
      sent.push(request);
      await answer(request);
      return university.text({
        ...request,
        body: request.body?.replace(/\b(j_username|asdf)=zxabc0\d/, "$1=demo") ?? null,
      });
    },
    download: (request) => university.download(request),
    clearCookies: (hosts) => university.clearCookies(hosts),
  };
  const store = createAppStore({ ...createTestEnvironment().deps(MONDAY), transport, autoRefresh: false });
  stores.push(store);
  await store.ready;
  const paths = () => sent.map((request) => parseUrl(request.url)?.path);
  return { account: store.actions.account, store, sent, paths };
}
const timetableRead = (store: AppStoreHandle) =>
  until(() => expect(store.getSnapshot().connections.refresh.feedsReadAt.alma).not.toBeNull());
const silent = (host: string) => (request: TransportRequest) => {
  if (hostOf(request.url) === host) throw new UniError("timeout", { host });
};

describe("the first start's question whether ILIAS answers", () => {
  it("sends one request and nothing to another host, whatever comes back", async () => {
    const open = await firstStart();
    expect(await open.account.uniReach()).toBe("open");
    const outside = await firstStart(silent("ovidius.uni-tuebingen.de"));
    expect(await outside.account.uniReach()).toBe("outside");
    for (const { sent } of [open, outside])
      expect(sent.map((request) => [request.method, request.url, request.body])).toEqual([
        ["GET", "https://ovidius.uni-tuebingen.de/robots.txt", null],
      ]);
  });

  it("asks nothing while a login is stored", async () => {
    const { account, sent } = await firstStart();
    await account.saveUniLogin("zxabc01", "pw");
    const before = sent.filter((request) => request.url.endsWith("/robots.txt")).length;
    expect(await account.uniReach()).toBe("open");
    expect(sent.filter((request) => request.url.endsWith("/robots.txt"))).toHaveLength(before);
  });
});

describe("the degrees after the first start's sign-in", () => {
  it("come before everything else in Alma, are read once, and the feed links follow", async () => {
    const { account, store, paths } = await firstStart();
    expect(await account.saveUniLogin("zxabc01", "pw", true)).toBe("verified");
    expect(await account.readDegrees()).toMatchObject({ kind: "read", degrees: [ECOBA] });
    expect(paths()).not.toContain(ALMA_PATHS.timetable.split("?")[0]);
    await timetableRead(store);
    expect(await account.readDegrees()).toMatchObject({ kind: "read" });
    // The page, the tab's form and the page it leads to.
    expect(paths().filter((path) => path === STUDY)).toHaveLength(2);
  });

  it("are never asked for by a sign-in from Einstellungen", async () => {
    const { account, store, paths } = await firstStart();
    await account.saveUniLogin("zxabc01", "pw");
    await timetableRead(store);
    expect(paths()).not.toContain(STUDY);
  });

  it("fail without holding up the rest, and are asked for again", async () => {
    let down = true;
    const { account, store } = await firstStart((request) => {
      if (down && parseUrl(request.url)?.path === STUDY) throw new UniError("network", {});
    });
    await account.saveUniLogin("zxabc01", "pw", true);
    expect(await account.readDegrees()).toEqual({ kind: "failed", problem: "offline" });
    await timetableRead(store);
    down = false;
    expect(await account.readDegrees()).toMatchObject({ kind: "read", degrees: [ECOBA] });
  });

  it.each(["the first reading", "one asked for again"])(
    "keep the next account's password from Alma: %s",
    async (which) => {
      const again = which !== "the first reading";
      let down = again;
      let held = Promise.resolve();
      const { account, store, sent } = await firstStart(async (request) => {
        if (hostOf(request.url) !== "alma.uni-tuebingen.de") return;
        if (down) throw new UniError("network", {});
        await held;
      });
      let release = () => {};
      const hold = () => (held = new Promise((resolve) => (release = resolve)));
      if (!again) hold();
      await account.saveUniLogin("zxabc01", "first", true);
      if (again) {
        expect(await account.readDegrees()).toMatchObject({ kind: "failed" });
        await until(() => expect(store.getSnapshot().connections.refresh.running).toBe(false));
        down = false;
        hold();
        void account.readDegrees();
      }
      const second = account.saveUniLogin("zxabc02", "second", true);
      // Long enough for the second sign-in to be through, were it not waiting for the first account's reading.
      await Promise.race([second, new Promise((resolve) => setTimeout(resolve, 1500))]);
      release();
      expect(await second).toBe("verified");
      expect(await account.readDegrees()).toMatchObject({ kind: "read" });
      const logins = sent.flatMap(({ url, body }) =>
        hostOf(url) === "alma.uni-tuebingen.de" && body?.includes("asdf=") ? [new URLSearchParams(body)] : [],
      );
      const pairs = logins.map((form) => `${form.get("asdf")} ${form.get("fdsa")}`);
      expect(new Set(pairs)).toEqual(new Set(["zxabc01 first", "zxabc02 second"]));
    },
  );

  it("go with the login, and the demo student has some too", async () => {
    const { account } = await firstStart();
    await account.saveUniLogin("zxabc01", "pw", true);
    await account.readDegrees();
    await account.removeUniLogin();
    expect(await account.readDegrees()).toEqual({ kind: "failed", problem: "login-rejected" });
    expect(await account.saveUniLogin("demo", "demo", true)).toBe("demo");
    expect(await account.readDegrees()).toMatchObject({ kind: "read", degrees: [ECOBA] });
  });
});
