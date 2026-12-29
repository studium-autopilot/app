import { describe, expect, it } from "vitest";
import type { Runtime } from "../runtime";
import { runNotion, stopNotion, withoutNotion, type NotionWork } from "./sync";
import { NO_NOTION } from "./values";

/** A runtime with a Notion that never answers, as far as a sync needs it before its first request. */
function stalled() {
  let asked = 0;
  const rt = {
    deps: {
      clock: { now: () => 0 },
      secrets: { get: async () => JSON.stringify({ accessToken: "ntn_x", refreshToken: null }) },
      notion: {
        origin: "https://mcp.example.org",
        fetch: () => (asked++, new Promise(() => undefined)),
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
    notion: { running: null, abort: null, next: null, progress: null, held: 0, signIn: 0 },
    changed: () => undefined,
  } as unknown as Runtime;
  return { rt, asked: () => asked };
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
