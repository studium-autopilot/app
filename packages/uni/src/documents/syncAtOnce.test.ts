import { describe, expect, it } from "vitest";
import { THROTTLE } from "../config";
import { TEMP_DIR } from "./fileSystem";
import { createHarness, documentFiles, oneCourse, pdf, serve, B110_FOLDER, type PageItem } from "./testing";

const SECOND = 1_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const files = (folder: number, count: number): PageItem[] =>
  Array.from({ length: count }, (_, index) => ({ ref: String(folder * 100 + index), type: "file" as const, title: `Blatt ${folder}-${index}` }));

describe("syncDocuments at once", () => {
  it("fetches up to four pages and files at once, never more and starts at least 250 ms apart", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    const folders = Array.from({ length: 8 }, (_, index) => 20 + index);
    oneCourse(h, folders.map((ref) => ({ ref: String(ref), type: "fold" as const, title: `Ordner ${ref}` })));
    for (const ref of folders) {
      serve(h, String(ref), "fold", files(ref, 5));
      for (const item of files(ref, 5)) h.ilias.files.set(item.ref, pdf(item.title));
    }
    h.ilias.latencyMs = SECOND;

    const report = await h.sync();
    expect([report.stop, report.listed, report.downloaded]).toEqual([null, 10, 40]);
    expect(documentFiles(h.fs)).toHaveLength(40);
    expect(h.load.peak).toBe(4);
    const gaps = h.load.starts.slice(1).map((start, index) => start - (h.load.starts[index] ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(250);
    // 50 requests of a second each: 50 s one at a time, about a quarter of that four at once.
    expect(report.finishedAt - report.startedAt).toBeLessThan(16 * SECOND);
  });

  it("ignores the listing of a folder its parent's listing, read at the same time, no longer has", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "Vorlesung" }]);
    serve(h, "20", "fold", [{ ref: "30", type: "fold", title: "Alt" }]);
    serve(h, "30", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    serve(h, "20", "fold", []);
    serve(h, "30", "fold", [{ ref: "31", type: "file", title: "Spät" }]);
    h.ilias.files.set("31", pdf("Spät"));
    const report = await h.sync();
    expect(report.stop).toBeNull();
    const dump = h.store.dump();
    expect(dump.containers.find((row) => row.id === "30")?.removedAt).not.toBeNull();
    expect(dump.documents.map((row) => row.id)).toEqual([]);
    expect(documentFiles(h.fs)).toEqual([]);
  });

  it("lists nothing while it downloads: a folder renamed in the run of a slow download ends up with the file in it", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "Vorlesung" }]);
    serve(h, "20", "fold", [{ ref: "30", type: "fold", title: "Alt" }]);
    serve(h, "30", "fold", [{ ref: "31", type: "file", title: "Skript" }]);
    h.ilias.latencyMs = SECOND;
    // Not there yet: the first run lists it, its download fails and is tried again later.
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([]);

    h.clock.advance(2 * DAY);
    h.ilias.files.set("31", pdf("Skript"));
    serve(h, "20", "fold", [{ ref: "30", type: "fold", title: "Neu" }]);
    // The file takes longer than the listing that renames its folder would.
    const sendsFile = (url: string) => /[?&]cmd=sendfile\b/.test(url);
    h.ilias.latencyMs = (request) => (sendsFile(request.url) ? 10 * SECOND : SECOND);
    const from = h.requests.length;
    const report = await h.sync();
    expect([report.stop, report.downloaded]).toEqual([null, 1]);
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Vorlesung/Neu/B110 Skript.pdf`]);
    // Memberships and the root, then the download alone, then the due folders.
    expect(h.requests.slice(from).map((request) => (sendsFile(request.url) ? "file" : "page"))).toEqual(["page", "page", "file", "page", "page"]);
  });

  it("keeps a local file renamed in the run that downloads the same bytes again where its row says", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "Vorlesung" }]);
    serve(h, "20", "fold", [{ ref: "31", type: "file", title: "Skript" }]);
    h.ilias.files.set("31", pdf("Skript"));
    h.ilias.latencyMs = SECOND;
    await h.sync();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Vorlesung/B110 Skript.pdf`]);

    // A new upload date: the file is outdated, and its download fails this time, so it waits in the queue for the next run.
    h.clock.advance(2 * DAY);
    serve(h, "20", "fold", [{ ref: "31", type: "file", title: "Skript", props: ["pdf", "1.2 MB", "13. Okt 2026, 10:00"] }]);
    h.ilias.intercept = (request) => (/[?&]cmd=sendfile\b/.test(request.url) ? { status: 404, body: "" } : null);
    await h.sync();
    h.ilias.intercept = null;

    // The same bytes again, slowly, and the folder due with the file renamed: a listing beside the download would rename it
    // while it is in flight, when the move of a downloading file is left out.
    h.clock.advance(2 * DAY);
    serve(h, "20", "fold", [{ ref: "31", type: "file", title: "Skript neu", props: ["pdf", "1.2 MB", "13. Okt 2026, 10:00"] }]);
    h.ilias.latencyMs = (request) => (/[?&]cmd=sendfile\b/.test(request.url) ? 5 * SECOND : SECOND);
    const report = await h.sync();
    expect(report.stop).toBeNull();
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/Vorlesung/B110 Skript neu.pdf`]);
    expect(h.store.dump().documents.find((row) => row.id === "31")).toMatchObject({ file: "local", deletedAt: null });
    // The next run finds the file where its row says.
    h.clock.advance(HOUR);
    expect((await h.sync()).deletedByStudent).toBe(0);
  });

  it("applies what pages say in the order they were asked for: an older, slower answer never moves a file back", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "A" }, { ref: "21", type: "fold", title: "B" }]);
    serve(h, "20", "fold", [{ ref: "31", type: "file", title: "Skript" }]);
    serve(h, "21", "fold", []);
    h.ilias.files.set("31", pdf("Skript"));
    h.ilias.latencyMs = SECOND;
    await h.sync();

    // A is asked first and still answers with the file; ILIAS moves it to B, whose newer answer comes back first.
    h.clock.advance(2 * DAY);
    serve(h, "21", "fold", [{ ref: "31", type: "file", title: "Skript" }]);
    h.ilias.latencyMs = (request) => (/ref_id=20\b/.test(request.url) ? 3 * SECOND : SECOND);
    await h.sync();
    expect(h.store.dump().documents.find((row) => row.id === "31")?.parentId).toBe("21");
    expect(documentFiles(h.fs)).toEqual([`${B110_FOLDER}/B/B110 Skript.pdf`]);
  });

  it("starts no request after a 503, also while earlier pages wait for their turn", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    const refs = ["20", "21", "22", "23", "24"];
    oneCourse(h, refs.map((ref) => ({ ref, type: "fold" as const, title: `Ordner ${ref}` })));
    for (const ref of refs) serve(h, ref, "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    // 20, 21 and 23 answer slowly; 22 answers first, with a 503. A place freed by 20 must not go to 24.
    h.clock.advance(2 * DAY);
    h.ilias.latencyMs = (request) => (/ref_id=22\b/.test(request.url) ? SECOND : 3 * SECOND);
    h.ilias.intercept = (request) => (/ref_id=22\b/.test(request.url) ? { status: 503, body: "" } : null);
    const from = h.requests.length;
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 503 });
    expect(h.requests.slice(from).some((request) => /ref_id=24\b/.test(request.url))).toBe(false);
  });

  it("reports the network a piece found out of reach, also after a sibling's 429, and still records the 429", async () => {
    expect(await reachAnd429(SECOND, 3 * SECOND)).toEqual({ stop: { reason: "offline" }, backoffMs: 600_000 });
    expect(await reachAnd429(3 * SECOND, SECOND)).toEqual({ stop: { reason: "offline" }, backoffMs: 600_000 });
  });

  /** Folder 20 loses the connection after `lostMs`, folder 21 gets a 429 of 10 minutes after `refusedMs`. */
  async function reachAnd429(lostMs: number, refusedMs: number) {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "A" }, { ref: "21", type: "fold", title: "B" }]);
    serve(h, "20", "fold", []);
    serve(h, "21", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    h.ilias.latencyMs = (request) => (/ref_id=21\b/.test(request.url) ? refusedMs : lostMs);
    h.ilias.intercept = (request) => {
      if (/ref_id=20\b/.test(request.url)) throw new Error("connection lost");
      return /ref_id=21\b/.test(request.url) ? { status: 429, headers: { "retry-after": "600" }, body: "" } : null;
    };
    const report = await h.sync();
    return { stop: report.stop, backoffMs: ((await h.store.syncState()).backoffUntil ?? 0) - report.finishedAt };
  }

  it("records a 429/5xx a piece got also when another piece fails beside it", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "A" }, { ref: "21", type: "fold", title: "B" }]);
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
    oneCourse(h, [{ ref: "20", type: "fold", title: "A" }, { ref: "21", type: "fold", title: "B" }]);
    serve(h, "20", "fold", []);
    serve(h, "21", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    h.ilias.latencyMs = (request) => (/ref_id=21\b/.test(request.url) ? 10 * SECOND : SECOND);
    h.ilias.intercept = (request) => (/ref_id=20\b/.test(request.url) ? { status: 503, body: "" } : null);
    const writes: { at: number; backoffUntil: number | null }[] = [];
    const put = h.store.putSyncState.bind(h.store);
    h.store.putSyncState = async (row) => {
      writes.push({ at: h.clock.now(), backoffUntil: row.backoffUntil });
      return put(row);
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 503 });
    // Held back while B's page is still on its way (a run killed then keeps it), not only when the run ends.
    expect(writes.some((write) => write.backoffUntil !== null && write.at < report.finishedAt - 5 * SECOND)).toBe(true);
    const state = await h.store.syncState();
    expect([state.unavailableRuns, state.backoffUntil]).toEqual([1, report.finishedAt + 15 * 60_000]);
  });

  /**
   * Six files in one folder, four fetched at once; `answer` gets each file request's number in the order they start. `answered`:
   * the numbers whose answer came.
   */
  function sixFiles(answer: (index: number) => { latencyMs: number; reply: { status: number; body: string } | null }) {
    const h = createHarness({ network: THROTTLE.ilias });
    const items = files(20, 6);
    oneCourse(h, [{ ref: "20", type: "fold", title: "Vorlesung" }]);
    serve(h, "20", "fold", items);
    for (const item of items) h.ilias.files.set(item.ref, pdf(item.title));
    const sendsFile = (url: string) => /[?&]cmd=sendfile\b/.test(url);
    const numbers = new Map<object, number>();
    h.ilias.latencyMs = (request) => {
      if (!sendsFile(request.url)) return SECOND;
      numbers.set(request, numbers.size);
      return answer(numbers.size - 1).latencyMs;
    };
    const answered = new Set<number>();
    h.ilias.intercept = (request) => {
      const index = numbers.get(request);
      if (index === undefined) return null;
      answered.add(index);
      return answer(index).reply;
    };
    const fileRequests = () => h.requests.filter((request) => sendsFile(request.url)).length;
    return { h, answered, fileRequests };
  }

  it("starts no download after a 429, also while the download that got it still cleans up", async () => {
    const { h, answered, fileRequests } = sixFiles((index) =>
      index > 0 ? { latencyMs: 3 * SECOND, reply: null } : { latencyMs: SECOND, reply: { status: 429, body: "" } });
    // Its temporary file takes long to go: the other three finish meanwhile, and their places must stay empty.
    const remove = h.fs.remove.bind(h.fs);
    h.fs.remove = async (path) => {
      if (answered.has(0) && path.startsWith(TEMP_DIR)) await h.sleep(5 * SECOND);
      return remove(path);
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 429 });
    expect(fileRequests()).toBe(4);
  });

  it("starts no transfer when a 429 comes while a download sets up its temporary file", async () => {
    const { h, fileRequests } = sixFiles((index) =>
      index > 0 ? { latencyMs: 3 * SECOND, reply: null } : { latencyMs: SECOND, reply: { status: 429, body: "" } });
    // The fourth download's set-up (clearing its temporary file) takes 2 s: the first file's 429 comes in the middle of it.
    let removes = 0;
    const remove = h.fs.remove.bind(h.fs);
    h.fs.remove = async (path) => {
      if (path.startsWith(TEMP_DIR) && ++removes === 4) await h.sleep(2 * SECOND);
      return remove(path);
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 429 });
    expect(fileRequests()).toBe(3);
    // Its lease is given back: the file waits for the next run, not for a crashed download's lease to run out.
    expect(h.store.dump().documents.filter((row) => row.file === "downloading")).toEqual([]);
  });

  it("starts no download whose turn comes after a 429, though it was taken before", async () => {
    // 0: a 429 after 4 s. 1: done after 1 s, then placed slowly. 2: a 404 after 1.5 s: its place goes to a fifth download, which
    // waits behind 1's placement for its start and gets it only after the 429. 3: slow.
    const { h, fileRequests } = sixFiles((index) => {
      if (index === 0) return { latencyMs: 4 * SECOND, reply: { status: 429, body: "" } };
      if (index === 1) return { latencyMs: SECOND, reply: null };
      if (index === 2) return { latencyMs: 1.5 * SECOND, reply: { status: 404, body: "" } };
      return { latencyMs: 10 * SECOND, reply: null };
    });
    let placed = false;
    const move = h.fs.move.bind(h.fs);
    h.fs.move = async (from, to) => {
      if (!placed && from.startsWith(TEMP_DIR)) {
        placed = true;
        await h.sleep(5 * SECOND);
      }
      return move(from, to);
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 429 });
    expect(fileRequests()).toBe(4);
  });

  /** Folder 20 answers first with a 503 and no Retry-After (15 min by the fallback); folder 21 later with a 429 of `seconds`. */
  async function twoStops(seconds: number) {
    const h = createHarness({ network: THROTTLE.ilias });
    oneCourse(h, [{ ref: "20", type: "fold", title: "A" }, { ref: "21", type: "fold", title: "B" }]);
    serve(h, "20", "fold", []);
    serve(h, "21", "fold", []);
    h.ilias.latencyMs = SECOND;
    await h.sync();

    h.clock.advance(2 * DAY);
    h.ilias.latencyMs = (request) => (/ref_id=21\b/.test(request.url) ? 3 * SECOND : SECOND);
    h.ilias.intercept = (request) => {
      if (/ref_id=20\b/.test(request.url)) return { status: 503, body: "" };
      if (/ref_id=21\b/.test(request.url)) return { status: 429, headers: { "retry-after": String(seconds) }, body: "" };
      return null;
    };
    const report = await h.sync();
    return report.stop?.reason === "unavailable" ? { status: report.stop.status, backoffMs: report.stop.until - report.finishedAt } : report.stop;
  }

  it("keeps the longest backoff of pieces that stopped at once, a missing Retry-After by its fallback", async () => {
    expect(await twoStops(3_600)).toEqual({ status: 429, backoffMs: 3_600_000 });
    expect(await twoStops(60)).toEqual({ status: 503, backoffMs: 15 * 60_000 });
  });
});
