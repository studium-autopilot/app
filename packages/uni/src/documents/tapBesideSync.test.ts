import { describe, expect, it } from "vitest";
import { notUrgent } from "../http/throttle";
import type { DownloadResult } from "./download";
import { DATE, FILE, script, SECOND, world } from "./tapTesting";
import { documentFiles, oneCourse, pdf, serve, type PageItem } from "./testing";

describe("a tap that found the file's download running", () => {
  /** Joins a download that ends as `end` and says what the tap answered and how often it asked ILIAS itself. */
  async function after(end: DownloadResult) {
    const { h, transfers, requested, sync, tap } = world([script], () => 0);
    h.ilias.files.set("1001", pdf("Skript"));
    const first = sync();
    await h.pass(10 * SECOND);
    await first;
    transfers.set("1001", { end: Promise.resolve(end).finally(() => transfers.delete("1001")), urgency: notUrgent() });
    const answer = tap();
    await h.pass(10 * SECOND);
    return { answer: await answer, asked: requested(), counted: (await h.store.syncState()).unavailableRuns };
  }

  it("asks ILIAS nothing again after a login, a pause, a closed network or a refusal, and counts no pause twice", async () => {
    const unclear = { kind: "refused", reason: "paused" } as unknown as Extract<
      DownloadResult,
      { kind: "stopped" }
    >["stop"];
    for (const stop of [
      { reason: "login" as const, attempt: unclear as never },
      { reason: "unavailable" as const, status: 429, retryAfterSeconds: 600 },
      { reason: "vpn-required" as const },
      { reason: "offline" as const },
    ]) {
      const { answer, asked, counted } = await after({ kind: "stopped", stop });
      expect([answer.kind, answer.kind === "stopped" && answer.stop.reason]).toEqual(["stopped", stop.reason]);
      expect([asked, counted]).toEqual([0, 0]);
    }
    const refused = await after({ kind: "failed", problem: "no-access" });
    expect([refused.answer, refused.asked]).toEqual([{ kind: "failed", problem: "no-access" }, 0]);
  });

  it("loads the file itself when that work was given up or only the limit for files loaded ahead stopped it", async () => {
    for (const end of [{ kind: "oversize" }, { kind: "stopped", stop: { reason: "aborted" } }] as const) {
      const { answer, asked } = await after(end);
      expect([answer.kind, asked]).toEqual(["ok", 1]);
    }
  });
});

describe("a tap while a sync runs", () => {
  it("says how long ILIAS asked to wait, also when storing that takes a moment (bug: it said until now)", async () => {
    const { h, sync, tap } = world([{ ...script, props: ["pdf", "1 MB", DATE] }], (url) =>
      FILE.test(url) ? 5 * SECOND : 0,
    );
    h.ilias.intercept = (request) =>
      FILE.test(request.url) ? { status: 429, body: "", headers: { "retry-after": "600" } } : null;
    const update = h.store.updateSyncState.bind(h.store);
    h.store.updateSyncState = async (change) => {
      await h.sleep(3 * SECOND);
      return update(change);
    };
    const run = sync();
    // The sync's own first write, then the file is on its way.
    await h.pass(4 * SECOND);
    const asked = h.clock.now();
    const tapped = tap().then(async (answer) => ({ answer, stored: (await h.store.syncState()).backoffUntil }));
    await h.pass(60 * SECOND);
    await run;
    const { answer, stored } = await tapped;
    expect(stored).toBeGreaterThan(asked + 600 * SECOND);
    expect(answer).toEqual({ kind: "stopped", stop: { reason: "unavailable", status: 429, until: stored } });
    expect((await h.store.syncState()).unavailableRuns).toBe(1);
  });

  it("loads the file once: the sync that comes to it later finds it there", async () => {
    const big = ["1002", "1003", "1004", "1005"].map((ref) => ({
      ref,
      type: "file" as const,
      title: `Aufzeichnung ${ref}`,
      props: ["mp4", "30 MB", DATE],
    }));
    const { h, requested, sync, tap } = world([...big, { ...script, props: ["pdf", "1 MB", DATE] }], (url) =>
      /100[2-5]/.test(url) ? 60 * SECOND : SECOND,
    );
    for (const { ref } of [...big, script]) h.ilias.files.set(ref, pdf(ref));
    const run = sync();
    await h.pass(10 * SECOND);
    expect(requested()).toBe(0);
    const tapped = tap();
    await h.pass(10 * SECOND);
    expect((await tapped).kind).toBe("ok");
    await h.pass(300 * SECOND);
    expect(await run).toMatchObject({ stop: null });
    expect(requested()).toBe(1);
    expect(documentFiles(h.fs)).toHaveLength(5);
  });

  it("puts the file where the sync moved its folder meanwhile, so it never counts as deleted by the student", async () => {
    const folder = (title: string): PageItem => ({ ref: "20", type: "fold", title });
    const { h, sync, tap } = world([folder("Alt")], (url) => (FILE.test(url) ? 60 * SECOND : 0));
    serve(h, "20", "fold", [script]);
    h.ilias.files.set("1001", pdf("Skript"));
    const first = sync();
    await h.pass(10 * SECOND);
    await first;
    const tapped = tap();
    await h.pass(5 * SECOND);
    oneCourse(h, [folder("Neu")]);
    const second = sync();
    await h.pass(10 * SECOND);
    await second;
    await h.pass(60 * SECOND);
    const answer = await tapped;
    expect(answer).toMatchObject({ kind: "ok", path: expect.stringContaining("/Neu/") });
    expect(documentFiles(h.fs)).toEqual([answer.kind === "ok" && answer.path]);
    const third = sync();
    await h.pass(10 * SECOND);
    expect((await third).deletedByStudent).toBe(0);
  });
});

it("a run that is given up doesn't wait for the next try of a broken connection", async () => {
  const { h, sync } = world([{ ...script, props: ["pdf", "1 MB", DATE] }], () => 0);
  h.ilias.intercept = (request) => {
    if (FILE.test(request.url)) throw new Error("connection lost");
    return null;
  };
  const listeners = new Set<() => void>();
  const signal = {
    aborted: false,
    addEventListener: (_: "abort", run: () => void) => void listeners.add(run),
    removeEventListener: (_: "abort", run: () => void) => void listeners.delete(run),
  };
  const started = h.clock.now();
  // The first try, a second's wait, the second try; then 4 s to the third.
  const run = sync(signal).then((report) => ({ report, at: h.clock.now() - started }));
  await h.pass(3 * SECOND);
  signal.aborted = true;
  for (const abort of [...listeners]) abort();
  await h.pass(20 * SECOND);
  const { report, at } = await run;
  expect(report.stop).toEqual({ reason: "aborted" });
  expect(at).toBeLessThan(3.5 * SECOND);
});
