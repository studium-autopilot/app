import { describe, expect, it } from "vitest";
import { BEGIN, flowAfter, stepOf, type Flow, type FlowEvent } from "./flow";

const walk = (...events: FlowEvent[]): Flow => events.reduce(flowAfter, BEGIN);

describe("the way through the first start", () => {
  it("goes on and back by the pages one came by", () => {
    const there = walk({ kind: "go", to: "login" }, { kind: "go", to: "programme" });
    expect(there.trail).toEqual(["start", "login"]);
    expect(flowAfter(there, { kind: "back" }).page).toBe("login");
    expect(flowAfter(BEGIN, { kind: "back" })).toBe(BEGIN);
  });

  it("doesn't ask for the folder again on the way back from the sign-in", () => {
    const asked = walk({ kind: "go", to: "folder" });
    expect(stepOf(asked.page)).toBe("login");
    expect(flowAfter(flowAfter(asked, { kind: "go", to: "login" }), { kind: "back" }).page).toBe("start");
    expect(flowAfter(flowAfter(asked, { kind: "go", to: "programme" }), { kind: "back" }).page).toBe("folder");
  });

  it("has no way back to the sign-in once the university has answered", () => {
    const told = walk({ kind: "go", to: "login" }, { kind: "told", title: "Biologie", semester: 3 });
    expect(told).toMatchObject({ page: "semester", trail: [], told: true, semester: 3, first: 3 });
    expect(walk({ kind: "go", to: "login" }, { kind: "unsure" })).toMatchObject({ page: "programme", trail: [] });
  });

  it("keeps the semester of who corrects the programme", () => {
    const corrected = walk(
      { kind: "told", title: "Biologie", semester: 3 },
      { kind: "go", to: "programme" },
      { kind: "picked", title: "Chemie", parts: false },
    );
    expect(corrected).toMatchObject({
      page: "semester",
      title: "Chemie",
      semester: 3,
      first: 3,
      told: true,
      named: false,
    });
  });

  it("asks for the other subject of two, and names both once it is said", () => {
    const first = walk({ kind: "go", to: "programme" }, { kind: "picked", title: "B.A. Geschichte", parts: true });
    expect(first.page).toBe("part");
    const both = flowAfter(first, { kind: "parted", title: "Philosophie" });
    expect(both).toMatchObject({ page: "semester", title: "B.A. Geschichte und Philosophie" });
    const other = flowAfter(flowAfter(both, { kind: "back" }), { kind: "parted", title: "Latein" });
    expect(other).toMatchObject({ title: "B.A. Geschichte und Latein", trail: ["start", "programme", "part"] });
    expect(flowAfter(first, { kind: "parted", title: null }).title).toBe("B.A. Geschichte");
  });

  it("lays the first semester named in the middle, and the others beside it", () => {
    const chosen = walk({ kind: "picked", title: "Chemie", parts: false }, { kind: "semester", semester: 4 });
    expect([chosen.semester, chosen.first]).toEqual([4, 4]);
    const next = flowAfter(chosen, { kind: "semester", semester: 5 });
    expect([next.semester, next.first]).toEqual([5, 4]);
    expect(flowAfter(next, { kind: "semester", semester: 0 })).toBe(next);
  });
});
