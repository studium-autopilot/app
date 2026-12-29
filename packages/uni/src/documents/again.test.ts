import { describe, expect, it } from "vitest";
import { THROTTLE } from "../config";
import { UniError } from "../errors";
import { syncDocuments } from "./sync";
import { downloadDocument } from "./tap";
import { createHarness, documentFiles, oneCourse, pdf, serve } from "./testing";

const SECOND = 1_000;

/** A course with one folder and one file on a connection that takes a second per request, as the app syncs and taps. */
function world() {
  const h = createHarness({ network: THROTTLE.ilias });
  oneCourse(h, [
    { ref: "20", type: "fold", title: "Übungen" },
    { ref: "1001", type: "file", title: "Skript" },
  ]);
  serve(h, "20", "fold", []);
  h.ilias.files.set("1001", pdf("Skript"));
  h.ilias.latencyMs = SECOND;
  const deps = { ...h, transfers: new Map() };
  const requested = (part: RegExp) => h.requests.filter((request) => part.test(request.url)).length;
  /** The next `times` requests to `part` lose their connection. */
  const lose = (part: RegExp, times: number, error = () => new Error("connection lost")) => {
    let left = times;
    h.ilias.intercept = (request) => {
      if (left > 0 && part.test(request.url)) {
        left--;
        throw error();
      }
      return null;
    };
  };
  return {
    h,
    requested,
    lose,
    sync: () => syncDocuments({ ...deps, budget: { ms: 600_000 } }),
    tap: () => downloadDocument("1001", deps),
  };
}
const FILE = /1001/;
const FOLDER = /ref_id=20\b/;

describe("a connection that breaks off in a run", () => {
  it("costs the file or page it broke another try, not the run", async () => {
    for (const part of [FILE, FOLDER]) {
      const { h, lose, sync } = world();
      lose(part, 2);
      const run = sync();
      await h.pass(60 * SECOND);
      expect((await run).stop).toBeNull();
      expect(documentFiles(h.fs)).toHaveLength(1);
    }
  });

  it("ends the run after three tries", async () => {
    const { h, lose, requested, sync } = world();
    lose(FILE, 99);
    const run = sync();
    await h.pass(60 * SECOND);
    expect((await run).stop).toEqual({ reason: "offline" });
    expect(requested(FILE)).toBe(3);
  });

  it("ends a run that never reached ILIAS at its first request, and never repeats one that timed out", async () => {
    const offline = world();
    offline.lose(/./, 99);
    const first = offline.sync();
    await offline.h.pass(60 * SECOND);
    expect((await first).stop).toEqual({ reason: "offline" });
    expect(offline.requested(/./)).toBe(1);

    const slow = world();
    slow.lose(FILE, 99, () => new UniError("timeout", { host: "ovidius.uni-tuebingen.de" }));
    const second = slow.sync();
    await slow.h.pass(60 * SECOND);
    await second;
    expect(slow.requested(FILE)).toBe(1);
  });
});

describe("a tap on a file the sync is loading", () => {
  it("waits for that download instead of answering busy or loading it twice", async () => {
    const { h, requested, sync, tap } = world();
    h.ilias.latencyMs = (request) => (FILE.test(request.url) ? 20 * SECOND : SECOND);
    const run = sync();
    await h.pass(10 * SECOND);
    expect(requested(FILE)).toBe(1);
    const tapped = tap();
    await h.pass(30 * SECOND);
    expect(await tapped).toMatchObject({ kind: "ok" });
    await run;
    expect(requested(FILE)).toBe(1);
  });
});
