import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notionSyncs } from "../../state/notionActions";
import type { Runtime } from "../runtime";
import { notionContent } from "./documents";
import { runNotion, stopNotion, withoutNotion, type NotionWork } from "./sync";
import { NO_NOTION } from "./values";

const stored = vi.hoisted(() => ({ files: [] as unknown[] }));
vi.mock("@studium-autopilot/uni", async (original) => ({
  ...(await original<object>()),
  mirrorCandidates: async () => stored.files,
}));

type Said = { status: number; url: string; headers: { get(): null }; text(): Promise<string> };
const said = (url: string, status: number, body: unknown = null): Said => ({
  status,
  url,
  headers: { get: () => null },
  text: async () => JSON.stringify(body),
});
const never = () => new Promise<Said>(() => undefined);

/** A runtime as far as a sync needs it before its first answer: Notion never gives one, unless `fetch` does. */
function stalled(fetch: (url: string) => Promise<Said> = never) {
  let asked = 0;
  const secrets = new Map([["notion.access", JSON.stringify({ accessToken: "ntn_x", refreshToken: "nrt_x" })]]);
  const time = { now: 0 };
  const rt = {
    deps: {
      clock: { now: () => time.now },
      secrets: {
        get: async (name: string) => secrets.get(name) ?? null,
        set: async (name: string, value: string) => void secrets.set(name, value),
        delete: async (name: string) => void secrets.delete(name),
      },
      notion: {
        origin: "https://mcp.example.org",
        fetch: (url: string) => (asked++, fetch(url)),
        standIn: true,
      },
    },
    db: { run: async () => undefined, transaction: async (work: (tx: unknown) => unknown) => work(rt.db) },
    uni: { login: { stored: true } },
    device: {
      demo: false,
      notion: { ...NO_NOTION, consentedAt: 1 },
      notionRows: { sources: {}, entries: {}, tasks: {}, files: {} },
    },
    notion: { running: null, abort: null, next: null, progress: null, held: 0, renewing: null },
    changed: () => undefined,
  } as unknown as Runtime;
  return { rt, asked: () => asked, secrets, time };
}
const work = {} as NotionWork;

describe("whoever waits for a sync", () => {
  it("in the background waits no longer than its own time for one the student started", async () => {
    const { rt } = stalled();
    const mine = runNotion(rt, work, { deadline: 600_000 });
    const cut = new AbortController();
    const joined = runNotion(rt, work, { deadline: 25_000, cut: cut.signal });
    cut.abort();
    await joined;
    expect(rt.notion.running).not.toBeNull();
    await stopNotion(rt);
    await mine;
    expect(rt.notion.running).toBeNull();
  });

  it("in the background ends a request of its own under way, and the sync with it", async () => {
    const { rt, asked } = stalled();
    const cut = new AbortController();
    const own = runNotion(rt, work, { deadline: 25_000, cut: cut.signal });
    await expect.poll(asked).toBe(1);
    cut.abort();
    await own;
    await expect.poll(() => rt.notion.running).toBeNull();
    // Out of time isn't a problem the student could mend.
    expect(rt.device.notion.problem).toBeNull();
  });

  it("gets the time they came with, not that of the sync they joined", async () => {
    const { rt } = stalled();
    const cut = new AbortController();
    void runNotion(rt, work, { deadline: 25_000, cut: cut.signal });
    void runNotion(rt, work, { deadline: 600_000 });
    void runNotion(rt, work, { deadline: 25_000, cut: cut.signal });
    expect(rt.notion.next).toEqual({ deadline: 600_000 });
    cut.abort();
    await expect.poll(() => rt.notion.next).toBeNull();
    expect(rt.notion.running).not.toBeNull();
    await stopNotion(rt);
  });
});

it("starts nothing while the account's data goes, however it is asked for", async () => {
  const { rt, asked } = stalled();
  await withoutNotion(rt, async () => {
    await runNotion(rt, work, { deadline: 600_000 });
    expect(rt.notion.running).toBeNull();
  });
  expect(asked()).toBe(0);
  void runNotion(rt, work, { deadline: 600_000 });
  expect(rt.notion.running).not.toBeNull();
  await stopNotion(rt);
});

it("leaves nobody without a sync who asks for one while the last is ending", async () => {
  // Each step of the last one's end, the one between its loop and its clearing up among them.
  for (let steps = 0; steps < 40; steps++) {
    const { rt, asked } = stalled(async (url) => said(url, 500));
    let late: Promise<void> | undefined;
    const save = rt.db.run;
    rt.db.run = async (...given: Parameters<typeof save>) => {
      const saved = save(...given);
      if (late === undefined && rt.device.notion.problem === null && asked() > 0) {
        late = (async () => {
          for (let step = 0; step < steps; step++) await null;
          await runNotion(rt, work, { deadline: 600_000 });
        })();
      }
      return saved;
    };
    await runNotion(rt, work, { deadline: 600_000 });
    const once = asked();
    await late;
    await expect.poll(() => rt.notion.running).toBeNull();
    expect([steps, asked() >= 2, once > 0]).toEqual([steps, true, true]);
  }
});

describe("an access that ran out", () => {
  /** Notion refuses `ntn_x`; our server answers the renewal once `release` runs. */
  const refusing = () => {
    let release = () => undefined as void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const urls: string[] = [];
    const world = stalled(async (url) => {
      urls.push(new URL(url).pathname);
      if (url.startsWith("https://api.notion.com/")) return said(url, 401);
      if (!url.endsWith("/refresh")) return said(url, 204);
      await gate;
      return said(url, 200, { accessToken: "ntn_y", refreshToken: "nrt_y" });
    });
    return { ...world, urls, release: () => release() };
  };
  const BROKER = "/v1/notion/refresh";

  it("holds nobody past their time, and the new one is still kept", async () => {
    const { rt, urls, secrets, release } = refusing();
    const cut = new AbortController();
    const waiting = runNotion(rt, work, { deadline: 25_000, cut: cut.signal });
    await expect.poll(() => urls).toContain(BROKER);
    cut.abort();
    await waiting;
    await expect.poll(() => rt.notion.running).toBeNull();
    // The next sync waits for the same renewal instead of spending the refresh token again.
    void runNotion(rt, work, { deadline: 600_000 });
    await expect.poll(() => urls.filter((url) => url !== BROKER).length).toBe(2);
    release();
    await expect.poll(() => secrets.get("notion.access")).toContain("nrt_y");
    expect(urls.filter((url) => url === BROKER)).toHaveLength(1);
    await stopNotion(rt);
  });

  it("asks Notion no more when its renewal took the time that was left", async () => {
    const { rt, urls, time, release } = refusing();
    const run = runNotion(rt, work, { deadline: 25_000 });
    await expect.poll(() => urls).toContain(BROKER);
    time.now = 26_000;
    release();
    await run;
    expect(urls.filter((url) => url !== BROKER)).toHaveLength(1);
    expect(rt.device.notion.problem).toBeNull();
  });

  it("is not kept, and Notion told to forget it, once the student has disconnected", async () => {
    const { rt, urls, secrets, release } = refusing();
    void runNotion(rt, work, { deadline: 25_000 });
    await expect.poll(() => urls).toContain(BROKER);
    await stopNotion(rt);
    secrets.delete("notion.access");
    release();
    await expect.poll(() => urls).toContain("/v1/notion/revoke");
    expect(secrets.get("notion.access")).toBeUndefined();
  });
});

describe("a change the student makes in the app", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("starts its sync after a few seconds, but not while an account is changed", async () => {
    const { rt, asked } = stalled();
    const syncs = notionSyncs(work);
    syncs.changed(rt);
    let done = () => undefined as void;
    const changing = withoutNotion(rt, () => new Promise<void>((resolve) => (done = resolve)));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(asked()).toBe(0);
    done();
    await changing;
    syncs.changed(rt);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(asked()).toBe(1);
    await stopNotion(rt);
  });

  it("starts none when its write ends after the store began to close", async () => {
    const { rt, asked } = stalled();
    const syncs = notionSyncs(work);
    syncs.changed(rt);
    await syncs.close(rt);
    syncs.changed(rt);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(asked()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it("uploads over mobile data only what the app would load over it, and nothing while the student saves data", async () => {
  const row = (id: string, bytes: number) => ({ id, path: id, synced: { bytes, sha256: id } });
  stored.files = [row("small", 9e6), row("large", 11e6)];
  const sent = async (use?: "metered" | "saving") => {
    const files = { readBytes: async () => new Uint8Array(1) };
    const rt = { docs: {}, deps: { files, ...(use ? { dataUse: () => use } : {}) } } as unknown as Runtime;
    const given = await Promise.all(["small", "large"].map((id) => notionContent(rt, id)));
    return given.map((file) => (typeof file === "string" ? file : "sent"));
  };
  expect(await sent()).toEqual(["sent", "sent"]);
  expect(await sent("metered")).toEqual(["sent", "wifi"]);
  expect(await sent("saving")).toEqual(["wifi", "wifi"]);
});

it("keeps to the short budget of iOS's app refresh", async () => {
  const { rt, asked, time } = stalled();
  const syncs = notionSyncs(work);
  time.now = 16_000;
  await syncs.afterRefresh(rt, { scope: "all", kind: "background", budgetMs: 15_000 }, 0);
  expect(asked()).toBe(0);
  const usual = syncs.afterRefresh(rt, { scope: "all", kind: "background" }, 0);
  await vi.waitFor(() => expect(asked()).toBe(1));
  await stopNotion(rt);
  await usual;
});
