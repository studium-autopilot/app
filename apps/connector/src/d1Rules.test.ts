/**
 * `scripts/d1Rules.ts`: step 7's write comparison is advisory (D226). On 22.11.2026 a difference of insights' own (a DELETE at
 * 0.667 rows per run where the Worker writes 1) stopped a deploy that was fine; the comparison now only reports. The numbers
 * below are shaped like that run's: statements as the Worker writes them, counts invented.
 */
import { describe, expect, it } from "vitest";
import { allListed, compareFilled, compareSizes, compareWrites, fold, readInsights, sizeTolerance, type Counted, type Insight } from "../scripts/d1Rules";

const LINK = "INSERT INTO links (id, created_at) SELECT ?, ? FROM totals WHERE links < ?";
const CODE = "DELETE FROM pending WHERE key = ? AND kind = 'authorization' RETURNING data";
const UPLOAD = "UPDATE links SET snapshot = ? WHERE id = ?";
const READ = "SELECT links FROM totals";

const reference: Record<string, Counted> = { [LINK]: { runs: 1, written: 2 }, [CODE]: { runs: 2, written: 2 }, [UPLOAD]: { runs: 1, written: 1 }, [READ]: { runs: 4, written: 0 } };
const insight = (query: string, totalRowsWritten: number, numberOfTimesRun: number): Insight => ({ query, totalRowsWritten, numberOfTimesRun });

describe("the write comparison", () => {
  it("sets D1's rows per run beside Miniflare's and words each difference or gap as advice, never as a problem", () => {
    // Insights' own oddities of that run: eight link inserts where the e2e made one (same per run), a DELETE short of its rows,
    // the upload not listed at all.
    const { rows, advisory } = compareWrites(reference, [insight(`  ${LINK.replace(/ /g, "\n  ")}`, 16, 8), insight(CODE, 2, 3)]);
    expect(rows).toEqual([
      { sql: LINK, miniflare_per_run: 2, d1_per_run: 2, d1_runs: 8 },
      { sql: CODE, miniflare_per_run: 1, d1_per_run: 2 / 3, d1_runs: 3 },
      { sql: UPLOAD, miniflare_per_run: 1, d1_per_run: null, d1_runs: 0 },
    ]);
    expect(advisory).toEqual([
      `writes differ: ${CODE.slice(0, 60)}… Miniflare 1, D1 0.667 (2 rows in 3 runs)`,
      `not in insights: ${UPLOAD.slice(0, 60)}…`,
    ]);
  });

  it("has nothing to say when D1 counts as Miniflare does, and asks only about statements that write", () => {
    const insights = [insight(LINK, 4, 2), insight(CODE, 2, 2), insight(UPLOAD, 1, 1)];
    expect(compareWrites(reference, insights).advisory).toEqual([]);
    expect(allListed(reference, insights)).toBe(true);
    expect(allListed(reference, insights.slice(0, 2))).toBe(false);
  });

  it("reads a statement listed without a run as not counted, not as zero rows", () => {
    expect(compareWrites({ [UPLOAD]: { runs: 1, written: 1 } }, [insight(UPLOAD, 0, 0)])).toEqual({
      rows: [{ sql: UPLOAD, miniflare_per_run: 1, d1_per_run: null, d1_runs: 0 }],
      advisory: [`not in insights: ${UPLOAD.slice(0, 60)}…`],
    });
  });

  it("matches statements whatever their whitespace, as insights folds it", () => {
    expect(fold(" UPDATE links\n   SET snapshot = ?\tWHERE id = ? ")).toBe(UPLOAD);
  });

  // Verification of 22.11.2026 (C1-4): a row without `query` or an answer that wasn't a list threw in `allListed` and
  // `compareWrites`, which ended step 7 before the size and the space were measured.
  it("reads insights' answer as its rows, and names a shape it doesn't know instead of throwing", () => {
    const rows = [insight(LINK, 4, 2), { ...insight(CODE, 2, 2), avgRowsRead: 1, databaseId: null }];
    expect(readInsights(rows)).toEqual({ ok: true, rows });
    expect(readInsights([])).toEqual({ ok: true, rows: [] });
    expect(readInsights({ result: rows })).toEqual({ ok: false, problem: "not a list but object" });
    expect(readInsights(null)).toEqual({ ok: false, problem: "not a list but null" });
    const odd = "has no query as text or no counts as numbers";
    expect(readInsights([insight(LINK, 4, 2), { totalRowsWritten: 1, numberOfTimesRun: 1 }])).toEqual({ ok: false, problem: `row 2 of 2 ${odd}` });
    // What wrangler 4.157 passes through: a query that isn't text, counts as strings.
    expect(readInsights([{ query: 42, totalRowsWritten: 1, numberOfTimesRun: 1 }])).toEqual({ ok: false, problem: `row 1 of 1 ${odd}` });
    expect(readInsights([{ query: LINK, totalRowsWritten: "2", numberOfTimesRun: "3" }])).toEqual({ ok: false, problem: `row 1 of 1 ${odd}` });
    expect(readInsights([null])).toEqual({ ok: false, problem: `row 1 of 1 ${odd}` });
  });
});

// Verification of 22.11.2026 (C1-2): step 7 set d1 info's size beside size_after without comparing them, so a d1 info ten times
// size_after passed. 69,632 bytes is the live database of that day, which both reported.
describe("the size comparison", () => {
  const LIVE = 69_632;

  it("passes the two as they were live, and a write or two between the two reads", () => {
    expect(compareSizes(LIVE, LIVE)).toEqual({ kind: "within", apart: 0, allowed: 16_384 });
    expect(compareSizes(LIVE, LIVE + 4 * 4096)).toEqual({ kind: "within", apart: 16_384, allowed: 16_384 });
  });

  it("stops on a size d1 info reports otherwise, either way round", () => {
    // 1 % of 696,320 is under four pages.
    expect(compareSizes(LIVE, LIVE * 10)).toEqual({ kind: "beyond", apart: LIVE * 9, allowed: 16_384 });
    expect(compareSizes(LIVE, LIVE + 4 * 4096 + 1).kind).toBe("beyond");
    expect(compareSizes(LIVE * 10, LIVE).kind).toBe("beyond");
  });

  it("allows 1 % of a large database, where four pages would be a rounding error", () => {
    const large = 400_000_000;
    expect(sizeTolerance(large)).toBe(4_000_000);
    expect(compareSizes(large, large - 4_000_000).kind).toBe("within");
    expect(compareSizes(large, large - 4_000_001).kind).toBe("beyond");
  });

  it("names a d1 info without a size as no size, not as a match", () => {
    for (const info of [undefined, null, "69632", Number.NaN, -1]) expect(compareSizes(LIVE, info)).toEqual({ kind: "no_size" });
  });
});

// Verification of 22.11.2026 (C2-6): at 69,632 bytes the four pages are 23.5 % of the size, so a d1 info 1.2 times size_after
// passed. The reclaim probe's 1,000 rows grew the live database by 1,028,096 bytes that day.
describe("the size comparison at the reclaim probe's filled state", () => {
  const LIVE = 69_632;
  const GROWN = 1_028_096;
  const FILLED = LIVE + GROWN;
  const at = (sizeAfter: number, info: number) => ({ sizeAfter, info });

  it("catches a fifth apart, which the floor of four pages lets pass at today's size", () => {
    const info = Math.round(LIVE * 1.2);
    expect(compareSizes(LIVE, info).kind).toBe("within");
    expect(compareFilled(at(LIVE, info), FILLED, Math.round(FILLED * 1.2))).toEqual({ kind: "beyond", apart: 219_546, allowed: 16_384 });
    expect(compareFilled(at(LIVE, Math.round(LIVE / 1.2)), FILLED, Math.round(FILLED / 1.2)).kind).toBe("beyond");
  });

  it("passes the two when they agree, a page or two apart", () => {
    expect(compareFilled(at(LIVE, LIVE), FILLED, FILLED)).toEqual({ kind: "within", apart: 0, allowed: 16_384 });
    expect(compareFilled(at(LIVE, LIVE), FILLED, FILLED + 2 * 4096).kind).toBe("within");
  });

  it("calls a d1 info still at about its size from before the insert lagging, not a mismatch", () => {
    expect(compareFilled(at(LIVE, LIVE), FILLED, LIVE)).toEqual({ kind: "lagging" });
    // The janitor's page between the two reads.
    expect(compareFilled(at(LIVE, LIVE), FILLED, LIVE + 4096)).toEqual({ kind: "lagging" });
    expect(compareFilled(at(LIVE, LIVE), FILLED, undefined)).toEqual({ kind: "no_size" });
  });

  it("compares near 400 MB too, where the probe's growth lies within the 1 %", () => {
    const large = 400_000_000;
    expect(compareFilled(at(large, large + 4_100_000), large + GROWN, large + 4_100_000 + GROWN).kind).toBe("beyond");
    expect(compareFilled(at(large, large), large + GROWN, large).kind).toBe("within");
  });

  // Verification of 22.11.2026 (C3-3): from about 100 MB the probe's growth lay within the 1 %, so a d1 info that hadn't caught
  // up was compared as it was, and its megabyte tipped a size_after ½ % high over the tolerance: a stop after one ask.
  it("calls a d1 info that hasn't moved lagging at 200 MB too, so it is asked again, and judges the answer once it has", () => {
    const BASE = 200_000_000;
    const before = at(Math.round(BASE * 1.005), BASE);
    const filled = Math.round((BASE + GROWN) * 1.005);
    expect(compareSizes(filled, BASE)).toEqual({ kind: "beyond", apart: 2_033_236, allowed: 2_020_333 });
    expect(compareFilled(before, filled, BASE)).toEqual({ kind: "lagging" });
    expect(compareFilled(before, filled, BASE + 4096).kind).toBe("lagging");
    expect(compareFilled(before, filled, BASE + GROWN)).toEqual({ kind: "within", apart: 1_005_140, allowed: 2_020_333 });
  });

  it("calls nothing lagging that d1 info's own growth tells apart: a d1 info that moved, or a size_after that didn't grow", () => {
    const BASE = 200_000_000;
    // d1 info caught up, size_after 2 % high: a mismatch, as at the live size.
    expect(compareFilled(at(BASE * 1.02, BASE), (BASE + GROWN) * 1.02, BASE + GROWN).kind).toBe("beyond");
    // size_after didn't grow with the probe's rows while d1 info did not either: the two are only compared.
    const high = Math.round(LIVE * 1.3);
    expect(compareFilled(at(high, LIVE), high, LIVE)).toEqual({ kind: "beyond", apart: 20_890, allowed: 16_384 });
  });
});
