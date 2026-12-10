import { describe, expect, it } from "vitest";
import { UniError, type Alma, type AlmaEnrollments, type AlmaExamEntry, type AlmaResult } from "@studium-autopilot/uni";
import { checkEnrollments, enrollmentLog } from "./enrollments";

const TODAY = "2026-11-09";

/** An Alma whose page "Belegungen" reads as `result`, counting the runs. */
function alma(result: () => AlmaResult<AlmaEnrollments>) {
  const runs: number[] = [];
  const fake: Pick<Alma, "enrollments"> = {
    enrollments: async () => {
      runs.push(runs.length);
      return result();
    },
  };
  return { fake, runs };
}

describe("Alma's page Belegungen in the refresh", () => {
  it("reads what the page says, on the day", async () => {
    const { fake, runs } = alma(() => ({ kind: "ok", value: { kind: "none", semester: "WS 2026/27" }, signature: "" }));
    expect(await checkEnrollments(fake, TODAY)).toEqual({ kind: "ok", value: { on: TODAY, state: "none", semester: "WS 2026/27" } });
    expect(runs).toHaveLength(1);
  });

  it("keeps the exams and the units it doesn't model that a filled page lists", async () => {
    const exam: AlmaExamEntry = { title: "B709-3 Beispiel", moduleCode: "B709", status: "admitted", statusText: "zugelassen", semester: "WS 2026/27", dates: ["2027-02-01"] };
    const { fake } = alma(() => ({ kind: "ok", value: { kind: "entries", semester: "WS 2026/27", exams: [exam], others: [{ title: "Veranstaltung: X" }] }, signature: "" }));
    expect(await checkEnrollments(fake, TODAY)).toEqual({
      kind: "ok",
      value: { on: TODAY, state: "entries", semester: "WS 2026/27", exams: [exam], others: [{ title: "Veranstaltung: X" }] },
    });
  });

  it("counts a page it doesn't know as read: nothing to show, quietly, until tomorrow", async () => {
    const { fake } = alma(() => ({ kind: "unknown", signature: "entries" }));
    expect(await checkEnrollments(fake, TODAY)).toEqual({ kind: "ok", value: { on: TODAY, state: "unknown", semester: null } });
  });

  it("reports a failed login, a brake or no network, for the refresh to keep the last read", async () => {
    const rejected = alma(() => ({ kind: "login-failed", attempt: { kind: "refused", reason: "rejected" } }));
    expect(await checkEnrollments(rejected.fake, TODAY)).toEqual({ kind: "problem", problem: "login-rejected" });
    const braked = alma(() => ({ kind: "unavailable", status: 403, retryAfterSeconds: null }));
    expect(await checkEnrollments(braked.fake, TODAY)).toEqual({ kind: "problem", problem: "rate-limited" });
    const offline = alma(() => {
      throw new UniError("network", { host: "alma.uni-tuebingen.de" });
    });
    expect(await checkEnrollments(offline.fake, TODAY)).toEqual({ kind: "problem", problem: "offline" });
  });
});

describe("enrollmentLog", () => {
  it("names the read's state, and how many units the app doesn't model when there are any", () => {
    expect(enrollmentLog({ on: TODAY, state: "none", semester: "WS 2026/27" })).toEqual({ enrollments: "none" });
    expect(enrollmentLog({ on: TODAY, state: "entries", semester: "WS 2026/27", exams: [], others: [{ title: "X" }, { title: "Y" }] })).toEqual({
      enrollments: "entries",
      enrollmentOthers: 2,
    });
  });
});
