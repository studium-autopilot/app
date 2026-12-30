import { describe, expect, it } from "vitest";
import { THROTTLE } from "../config";
import { UniError } from "../errors";
import { DAY, filesAtOnce, SECOND } from "./atOnceTesting";
import { TEMP_DIR } from "./fileSystem";
import { relocateContainer } from "./relocate";
import { recordUnavailable } from "./schedule";
import { syncDocuments } from "./sync";
import { B110_FOLDER, createHarness, documentFiles, oneCourse, pdf, serve, START } from "./testing";
import { loadTree } from "./tree";

const HOUR = 3_600_000;

/** How a run whose pieces go at once stores a 429/5xx backoff: at once, the longest, the run counted once. */
describe("syncDocuments at once, backoff", () => {
  it("records a 429/5xx a piece got also when another piece fails beside it", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [
      { ref: "20", type: "fold", title: "A" },
      { ref: "21", type: "fold", title: "B" },
    ]);
    serve(h, "20", "fold", []);
    serve(h, "21", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    // B's listing, slower than A's 503, fails to be stored: the disk is full by then.
    let full = false;
    h.ilias.intercept = (request) => {
      if (/ref_id=21\b/.test(request.url)) full = true;
      return /ref_id=20\b/.test(request.url) ? { status: 503, body: "" } : null;
    };
    h.ilias.latencyMs = (request) => (/ref_id=21\b/.test(request.url) ? 3 * SECOND : SECOND);
    const put = h.store.putContainer.bind(h.store);
    h.store.putContainer = async (row) => {
      if (full && row.id === "21") throw new Error("disk full");
      return put(row);
    };
    await expect(h.sync()).rejects.toThrow("disk full");
    expect((await h.store.syncState()).backoffUntil).toBeGreaterThan(h.clock.now());
  });

  it("stores a 429/5xx's backoff the moment a piece gets it, before the others finish, and counts the run once", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [
      { ref: "20", type: "fold", title: "A" },
      { ref: "21", type: "fold", title: "B" },
    ]);
    serve(h, "20", "fold", []);
    serve(h, "21", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    h.ilias.latencyMs = (request) => (/ref_id=21\b/.test(request.url) ? 10 * SECOND : SECOND);
    h.ilias.intercept = (request) => (/ref_id=20\b/.test(request.url) ? { status: 503, body: "" } : null);
    const writes: { at: number; backoffUntil: number | null }[] = [];
    const update = h.store.updateSyncState.bind(h.store);
    h.store.updateSyncState = async (change) => {
      const row = await update(change);
      writes.push({ at: h.clock.now(), backoffUntil: row.backoffUntil });
      return row;
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 503 });
    // Held back while B's page is still on its way (a run killed then keeps it), not only when the run ends.
    expect(writes.some((write) => write.backoffUntil !== null && write.at < report.finishedAt - 5 * SECOND)).toBe(true);
    const state = await h.store.syncState();
    expect([state.unavailableRuns, state.backoffUntil]).toEqual([1, report.finishedAt + 15 * 60_000]);
  });

  it("keeps the count of 429/5xx runs in a row when an opened folder's run reads no page", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "A" }]);
    serve(h, "20", "fold", []);
    await h.sync();
    await recordUnavailable(h.store, h.clock.now(), null);
    await recordUnavailable(h.store, h.clock.now(), null);
    h.clock.advance(DAY);
    const open = async (folder: string) => {
      const attention = { opened: new Set([folder]), today: new Set<never>() };
      const work = syncDocuments({ ...h, attention, openedOnly: true, budget: { ms: 20 * SECOND } });
      await h.pass(20 * SECOND);
      const report = await work;
      return [report.listed, (await h.store.syncState()).unavailableRuns];
    };
    // A folder that is gone asks nothing; one that can't be reached asks, and gets no answer.
    expect(await open("99")).toEqual([0, 2]);
    h.ilias.intercept = () => {
      throw new UniError("network");
    };
    expect(await open("20")).toEqual([0, 2]);
    h.ilias.intercept = null;
    expect(await open("20")).toEqual([1, 0]);
  });

  it("stores a download's 429 backoff before that download has cleaned up", async () => {
    const { h, answered } = filesAtOnce((index) =>
      index > 0 ? { latencyMs: 3 * SECOND, reply: null } : { latencyMs: SECOND, reply: { status: 429, body: "" } },
    );
    // The refused download's temporary file takes 5 s to go: what is stored a second into it is what a kill then would leave.
    let stored: number | null | undefined;
    const remove = h.fs.remove.bind(h.fs);
    h.fs.remove = async (path) => {
      if (answered.has(0) && path.startsWith(TEMP_DIR) && stored === undefined) {
        await h.sleep(SECOND);
        stored = (await h.store.syncState()).backoffUntil;
        await h.sleep(4 * SECOND);
      }
      return remove(path);
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 429 });
    expect(stored).toBeGreaterThan(START);
  });

  it("stores a 429's backoff while another download's placement holds the run's queue", async () => {
    const { h } = filesAtOnce((index) => {
      if (index === 0) return { latencyMs: 2 * SECOND, reply: { status: 429, body: "" } };
      return { latencyMs: index === 1 ? SECOND : 10 * SECOND, reply: null };
    });
    // The second file is placed slowly (a large PDF's page keys); the first file's 429 comes in the middle of it.
    let stored: number | null | undefined;
    const move = h.fs.move.bind(h.fs);
    h.fs.move = async (from, to) => {
      if (stored === undefined && from.startsWith(TEMP_DIR)) {
        await h.sleep(2 * SECOND);
        stored = (await h.store.syncState()).backoffUntil;
        await h.sleep(3 * SECOND);
      }
      return move(from, to);
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 429 });
    expect(stored).toBeGreaterThan(START);
  });

  it("counts the run once when the download that got its 429 fails to give its row back", async () => {
    const { h, answered, refs } = filesAtOnce((index) =>
      index > 0 ? { latencyMs: 3 * SECOND, reply: null } : { latencyMs: SECOND, reply: { status: 429, body: "" } },
    );
    const put = h.store.putDocument.bind(h.store);
    h.store.putDocument = async (row) => {
      if (answered.has(0) && row.id === refs.get(0)) throw new Error("disk full");
      return put(row);
    };
    // The 429's first write is slow (a busy database): the run's end writes again before it has registered the run.
    let first = true;
    const update = h.store.updateSyncState.bind(h.store);
    h.store.updateSyncState = async (change) => {
      if (first && answered.has(0)) {
        first = false;
        await h.sleep(5 * SECOND);
      }
      return update(change);
    };
    await expect(h.sync()).rejects.toThrow("disk full");
    await h.pass(10 * SECOND);
    expect((await h.store.syncState()).unavailableRuns).toBe(1);
  });

  it("finishes a move a killed run left also while ILIAS holds the app back", async () => {
    const h = createHarness();
    oneCourse(h, [{ ref: "20", type: "fold", title: "Folien" }]);
    serve(h, "20", "fold", [{ ref: "31", type: "file", title: "Skript" }]);
    h.ilias.files.set("31", pdf("Skript"));
    await h.sync();
    // A rename killed between its two hops (case only: Folien → folien), and a 429 stored by a sibling meanwhile.
    const row = h.store.dump().containers.find((container) => container.id === "20");
    if (!row) throw new Error("fixture: folder 20");
    h.fs.failMove = (from) => from.endsWith(".renaming");
    expect(
      await relocateContainer({ fs: h.fs, store: h.store, tree: await loadTree(h.store) }, row, {
        ...row,
        name: "folien",
      }),
    ).toBe(false);
    h.fs.failMove = null;
    await h.store.updateSyncState((state) => ({ ...state, backoffUntil: h.clock.now() + HOUR }));
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "backoff" });
    expect((await h.store.syncState()).moving).toBeNull();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/folien/B110 Skript.pdf`]);
  });

  it("never counts back the 429/5xx runs a tap counted while the sync ran", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [
      { ref: "20", type: "fold", title: "A" },
      { ref: "21", type: "fold", title: "B" },
    ]);
    serve(h, "20", "fold", []);
    serve(h, "21", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    // A's 503 is stored at once (the run's first in a row); B answers later, by when a tap met a 503 too and counted the second.
    h.ilias.latencyMs = (request) => (/ref_id=21\b/.test(request.url) ? 3 * SECOND : SECOND);
    let tapped: Promise<number> | null = null;
    h.ilias.intercept = (request) => {
      if (/ref_id=21\b/.test(request.url)) tapped = recordUnavailable(h.store, h.clock.now(), null);
      return /ref_id=20\b/.test(request.url) ? { status: 503, body: "" } : null;
    };
    await h.sync();
    await tapped;
    expect((await h.store.syncState()).unavailableRuns).toBe(2);
  });

  /** Folder 20 answers first with a 503 and no Retry-After (15 min by the fallback); folder 21 later with a 429 of `seconds`. */
  async function twoStops(seconds: number) {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [
      { ref: "20", type: "fold", title: "A" },
      { ref: "21", type: "fold", title: "B" },
    ]);
    serve(h, "20", "fold", []);
    serve(h, "21", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    h.ilias.latencyMs = (request) => (/ref_id=21\b/.test(request.url) ? 3 * SECOND : SECOND);
    h.ilias.intercept = (request) => {
      if (/ref_id=20\b/.test(request.url)) return { status: 503, body: "" };
      if (/ref_id=21\b/.test(request.url))
        return { status: 429, headers: { "retry-after": String(seconds) }, body: "" };
      return null;
    };
    const report = await h.sync();
    return report.stop?.reason === "unavailable"
      ? { status: report.stop.status, backoffMs: report.stop.until - report.finishedAt }
      : report.stop;
  }

  it("leaves the pause a tap's 429/5xx asked for while the sync ran without one", async () => {
    const { status, backoffMs, runs } = await withTap("21", { 21: [SECOND, null], 22: [3 * SECOND, null] });
    expect([status, runs]).toEqual([null, 1]);
    // 15 minutes from the tap's answer, which came before the run's end.
    expect(backoffMs).toBeGreaterThan(14 * 60_000);
  });

  it("keeps the longest backoff of pieces that stopped at once, a missing Retry-After by its fallback", async () => {
    expect(await twoStops(3_600)).toEqual({ status: 429, backoffMs: 3_600_000 });
    expect(await twoStops(60)).toEqual({ status: 503, backoffMs: 15 * 60_000 });
  });

  /**
   * Folders 20, 21 and 22 at once, a day after they were listed: `answer` gives each folder's latency and reply; the run's report,
   * its backoff and the stored count of 429/5xx runs in a row come back. `tapAt`: the folder whose answer a tap's 503 comes with.
   */
  async function withTap(
    tapAt: string,
    answer: Record<string, [number, { status: number; headers?: Record<string, string>; body: string } | null]>,
  ) {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(
      h,
      ["20", "21", "22"].map((ref) => ({ ref, type: "fold" as const, title: `Ordner ${ref}` })),
    );
    for (const ref of ["20", "21", "22"]) serve(h, ref, "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    const folderOf = (url: string) => /ref_id=(2[012])\b/.exec(url)?.[1] ?? "";
    h.ilias.latencyMs = (request) => answer[folderOf(request.url)]?.[0] ?? SECOND;
    let tapped: Promise<number> | null = null;
    h.ilias.intercept = (request) => {
      const folder = folderOf(request.url);
      if (folder === tapAt) tapped = recordUnavailable(h.store, h.clock.now(), null);
      return answer[folder]?.[1] ?? null;
    };
    const report = await h.sync();
    await tapped;
    const state = await h.store.syncState();
    const status = report.stop?.reason === "unavailable" ? report.stop.status : null;
    return { status, backoffMs: (state.backoffUntil ?? 0) - report.finishedAt, runs: state.unavailableRuns };
  }

  it("counts the run after a tap's 429/5xx that came before its own first one", async () => {
    // The tap's 503 comes with 21 at 1 s (the first in a row); 22's 503 at 3 s is the second: 30 min by the fallback.
    expect(await withTap("21", { 21: [SECOND, null], 22: [3 * SECOND, { status: 503, body: "" }] })).toEqual({
      status: 503,
      backoffMs: 30 * 60_000,
      runs: 2,
    });
  });

  it("measures every answer by the count a tap raised: a missing Retry-After can then outlast one given", async () => {
    // 20: a 429 for 20 min at 1 s (the run is the first in a row); a tap counts the second at 2 s; 22's 503 at 3 s: 30 min.
    expect(
      await withTap("21", {
        20: [SECOND, { status: 429, headers: { "retry-after": "1200" }, body: "" }],
        21: [2 * SECOND, null],
        22: [3 * SECOND, { status: 503, body: "" }],
      }),
    ).toEqual({ status: 503, backoffMs: 30 * 60_000, runs: 2 });
  });
});
