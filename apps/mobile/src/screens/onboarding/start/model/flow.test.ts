import { describe, expect, it } from "vitest";
import { BEGIN, flowAfter, type Flow, type FlowEvent } from "./flow";

const walk = (...events: FlowEvent[]): Flow => events.reduce(flowAfter, BEGIN);

describe("the way through the first start", () => {
  it("goes on and back by the pages one came by", () => {
    const there = walk({ kind: "go", to: "login" }, { kind: "go", to: "programme" });
    expect(there.trail).toEqual(["start", "login"]);
    expect(flowAfter(there, { kind: "back" }).step).toBe("login");
    expect(flowAfter(BEGIN, { kind: "back" })).toBe(BEGIN);
  });

  it("has no way back to the sign-in once the university has answered", () => {
    const told = walk({ kind: "go", to: "login" }, { kind: "told", title: "Biologie", semester: 3 });
    expect(told).toMatchObject({ step: "semester", trail: [], told: true, semester: 3, first: 3 });
  });

  it("keeps the semester of who corrects the programme, and asks for the Variante again", () => {
    const corrected = walk(
      { kind: "told", title: "Biologie", semester: 3 },
      { kind: "tracked" },
      { kind: "go", to: "programme" },
      { kind: "picked", title: "Chemie" },
    );
    expect(corrected).toMatchObject({ step: "semester", title: "Chemie", semester: 3, tracked: false });
  });

  it("lays the first semester named in the middle, and the others beside it", () => {
    const chosen = walk({ kind: "picked", title: "Chemie" }, { kind: "semester", semester: 4 });
    expect([chosen.semester, chosen.first]).toEqual([4, 4]);
    const next = flowAfter(chosen, { kind: "semester", semester: 5 });
    expect([next.semester, next.first]).toEqual([5, 4]);
    expect(flowAfter(next, { kind: "semester", semester: 0 })).toBe(next);
  });
});
