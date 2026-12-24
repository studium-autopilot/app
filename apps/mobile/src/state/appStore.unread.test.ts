import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment, offlineTransport } from "../services/testing/nodeDeps";
import type { AppStoreDeps } from "../services/runtime";
import {
  fakeImapServer,
  fakeMail,
  PASSWORD,
  scriptedMailSockets,
  USER,
} from "../../../../packages/uni/src/mail/testing";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

const START = Date.UTC(2026, 10, 9, 9, 0);
let now = START;
const MONDAY: Clock = { now: () => now };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  now = START;
  while (stores.length) await stores.pop()?.close();
});

/** An installed, set-up app on the fake mail server with three unread mails, started again. */
async function started(
  options: { password?: string; loginState?: object; deps?: Partial<AppStoreDeps & { autoRefresh: boolean }> } = {},
) {
  const env = createTestEnvironment();
  const first = createAppStore(env.deps(MONDAY));
  await first.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await first.close();
  // The next start is a refresh's turn again.
  if (options.deps?.autoRefresh) now += 3_600_000;
  if (options.password !== "") {
    await env.secrets.set("uni.username", USER);
    await env.secrets.set("uni.password", options.password ?? PASSWORD);
  }
  if (options.loginState) {
    const db = openNodeDb(env.dbPath);
    const value = JSON.stringify(options.loginState);
    await db.run("INSERT OR REPLACE INTO device_value (key, value) VALUES ('loginState', ?)", [value]);
    await db.close();
  }
  const folders = { INBOX: [1, 2, 3, 4].map((uid) => fakeMail(uid, { flags: uid === 1 ? ["\\Seen"] : [] })) };
  const sockets = scriptedMailSockets({ imap: fakeImapServer({ username: USER, password: PASSWORD, folders }) });
  const store = createAppStore({ ...env.deps(MONDAY), mailSockets: sockets, ...options.deps });
  stores.push(store);
  await store.ready;
  const unread = () => store.getSnapshot().mail.unread;
  const lines = () =>
    sockets.connections.flatMap((c) => c.writes).map((w) => w.trim().split(" ").slice(1, 3).join(" "));
  /** Long enough for a login that should not happen to have happened. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
  return { env, store, sockets, unread, lines, settle };
}
const fresh = { pausedUntil: null, interactive: null };

describe("the unread mails at the app's start", () => {
  it("knows the number after one login per start that reads no mail, and follows the Postfach from then on", async () => {
    const { store, sockets, unread, lines, settle } = await started();
    await until(() => expect(unread()).toEqual({ kind: "known", count: 3 }));
    // Later in the same run of the app, when another login would be free to go.
    now += 10 * 60_000;
    await store.foreground();
    await settle();
    expect(sockets.opened("imap")).toBe(1);
    await until(() => expect(lines()).toEqual(["AUTHENTICATE PLAIN", 'STATUS "INBOX"', "LOGOUT"]));
    await store.actions.mail.noteUnread(2);
    expect(unread()).toEqual({ kind: "known", count: 2 });
    await store.actions.account.removeUniLogin();
    expect(unread()).toEqual({ kind: "unknown" });
  });

  it("asks nothing without a login, after a rejection, in the pause or in the background", async () => {
    const rejected = { rejectedAt: MONDAY.now(), services: { ilias: fresh, alma: fresh, mail: fresh } };
    const paused = {
      rejectedAt: null,
      services: { ilias: fresh, alma: fresh, mail: { ...fresh, pausedUntil: MONDAY.now() + 3_600_000 } },
    };
    for (const options of [
      { password: "" },
      { loginState: rejected },
      { loginState: paused },
      { deps: { inForeground: () => false } },
    ]) {
      const { sockets, unread, settle } = await started(options);
      await settle();
      expect(sockets.connections).toEqual([]);
      expect(unread()).toEqual({ kind: "unknown" });
    }
  });

  it("waits until ILIAS answered, and doesn't ask when the student left the app meanwhile", async () => {
    for (const stays of [true, false]) {
      let answer = () => {};
      const answered = new Promise<void>((resolve) => (answer = resolve));
      let here = true;
      const { sockets, unread, settle } = await started({
        deps: {
          autoRefresh: true,
          inForeground: () => here,
          transport: {
            ...offlineTransport,
            text: async (request) => answered.then(() => offlineTransport.text(request)),
          },
        },
      });
      await settle();
      expect(sockets.connections).toEqual([]);
      here = stays;
      answer();
      if (stays) await until(() => expect(unread()).toEqual({ kind: "known", count: 3 }));
      await settle();
      expect(sockets.opened("imap")).toBe(stays ? 1 : 0);
    }
  });

  it("never holds up the refresh, with a mail server that doesn't answer", async () => {
    const university = createDemoTransport({ clock: MONDAY, writeFile: async () => undefined });
    const asDemo = (body: string | null) => body?.replace(`=${USER}`, "=demo") ?? null;
    // The order, not the time: which refresh had ended when the app turned to the mail server.
    const lastRun = () => stores.at(-1)?.getSnapshot().connections.refreshRuns[0];
    let turnedToMail = (_run: ReturnType<typeof lastRun>) => {};
    const runBeforeMail = new Promise<ReturnType<typeof lastRun>>((resolve) => (turnedToMail = resolve));
    await started({
      deps: {
        autoRefresh: true,
        transport: {
          text: (request) => university.text({ ...request, body: asDemo(request.body) }),
          download: (request) => university.download({ ...request, body: asDemo(request.body) }),
          clearCookies: (hosts) => university.clearCookies(hosts),
        },
        mailSockets: { open: () => (turnedToMail(lastRun()), new Promise(() => {})) },
      },
    });
    expect(await runBeforeMail).toMatchObject({ kind: "auto", startedAt: now });
  });

  it("sends a wrong password once and then locks the login, as every other service does", async () => {
    const { store, sockets, unread, settle } = await started({ password: "falsch" });
    await until(() => expect(store.getSnapshot().connections.uniLogin.state).toBe("rejected"));
    await store.foreground();
    await settle();
    expect(sockets.opened("imap")).toBe(1);
    expect(unread()).toEqual({ kind: "unknown" });
    expect(await store.actions.mail.mailAccess()).toEqual({ kind: "refused" });
  });
});
