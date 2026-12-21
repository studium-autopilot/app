import { describe, expect, it } from "vitest";
import iliasLogin from "../../fixtures/ilias-pages/ilias-login.html?raw";
import { THROTTLE } from "../config";
import { html } from "../http/fakeTransport";
import { DAY, filesAtOnce, SECOND } from "./atOnceTesting";
import { TEMP_DIR, tempPathOf } from "./fileSystem";
import { createHarness, oneCourse, serve } from "./testing";

/** What a run whose pieces go at once still starts after a stop, and which stop it reports. */
describe("syncDocuments at once, stopped", () => {
  it("starts no request after a 503, also while earlier pages wait for their turn", async () => {
    const h = createHarness({ network: THROTTLE.ilias });
    const refs = ["20", "21", "22", "23", "24"];
    oneCourse(
      h,
      refs.map((ref) => ({ ref, type: "fold" as const, title: `Ordner ${ref}` })),
    );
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
    oneCourse(h, [
      { ref: "20", type: "fold", title: "A" },
      { ref: "21", type: "fold", title: "B" },
    ]);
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

  it("starts no download after a 429, also while the download that got it still cleans up", async () => {
    const { h, answered, fileRequests } = filesAtOnce((index) =>
      index > 0 ? { latencyMs: 3 * SECOND, reply: null } : { latencyMs: SECOND, reply: { status: 429, body: "" } },
    );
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
    const { h, fileRequests } = filesAtOnce((index) =>
      index > 0 ? { latencyMs: 3 * SECOND, reply: null } : { latencyMs: SECOND, reply: { status: 429, body: "" } },
    );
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
    const { h, fileRequests } = filesAtOnce((index) => {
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

  it("reports the stop met first, not the piece that returned first: a 429 whose download still cleans up before a login fails", async () => {
    const { h, answered, refs } = filesAtOnce(
      (index) => {
        if (index === 0) return { latencyMs: SECOND, reply: { status: 429, body: "" } };
        if (index === 1) return { latencyMs: 2 * SECOND, reply: html(iliasLogin) };
        return { latencyMs: 3 * SECOND, reply: null };
      },
      { loginResult: { kind: "done", outcome: { kind: "rejected" } } },
    );
    // The second file gets a page instead of the file, and the session check after it the login page too: its login fails.
    const files = h.ilias.intercept;
    h.ilias.intercept = (request) =>
      answered.has(1) && /baseClass=ilDashboardGUI/.test(request.url) ? html(iliasLogin) : (files?.(request) ?? null);
    // The refused file's temporary file takes 5 s to go; the second file's login fails meanwhile and its piece returns first.
    const remove = h.fs.remove.bind(h.fs);
    h.fs.remove = async (path) => {
      if (answered.has(0) && path === tempPathOf(refs.get(0) ?? "")) await h.sleep(5 * SECOND);
      return remove(path);
    };
    const report = await h.sync();
    expect(report.stop).toMatchObject({ reason: "unavailable", status: 429 });
  });
});
