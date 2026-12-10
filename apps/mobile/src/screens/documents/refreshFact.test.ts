import { describe, expect, it } from "vitest";
import type { ConnectionsSnapshot } from "../../state/connections";
import { refreshProblemText, refreshRunningText } from "../../ui/labels";
import { refreshFact } from "./refreshFact";

const TODAY = "2026-11-30";
type Refresh = ConnectionsSnapshot["refresh"];
const QUIET = { running: false, step: null, progress: null, problem: null, closed: null, lastSuccessAt: null } as unknown as Refresh;
const fact = (patch: Partial<Refresh>) => refreshFact({ refresh: { ...QUIET, ...patch }, uniLogin: { interactive: null } as ConnectionsSnapshot["uniLogin"] }, TODAY);

describe("refreshFact", () => {
  it("says when the data was last fetched, or that it never was", () => {
    expect(fact({})).toBe("Noch nicht aktualisiert");
    expect(fact({ lastSuccessAt: Date.UTC(2026, 10, 30, 8, 0) })).toBe("Aktualisiert 09:00");
  });

  it("puts a running refresh before the last one's problem, and the problem before when it last worked", () => {
    const lastSuccessAt = Date.UTC(2026, 10, 30, 8, 0);
    expect(fact({ problem: "offline", lastSuccessAt })).toBe(refreshProblemText("offline", null, null));
    expect(fact({ running: true, problem: "offline", lastSuccessAt })).toBe(refreshRunningText(null, null));
  });
});
