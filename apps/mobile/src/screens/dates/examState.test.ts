import type { Deck, Exam, Registration, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { PlanModule } from "../../services/planView";
import type { DeckRow } from "../../state/learning";
import { examPills, examPlace, examReadiness, examRegistration, examResults, sharedPill } from "./examState";

function exam(date: string, code: string, overrides: Partial<Exam> = {}): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return { event, moduleCode: code, date, sitting: "main", interimTest: false, estimated: false, done: false, open: true, ...overrides };
}

const window = (phase: Registration["phase"]): Registration => ({ event: { id: "w" } as StudyEvent, from: "2026-12-07", until: "2027-01-18", phase, registered: false, eventIds: ["w"] });

describe("examRegistration", () => {
  const read = "2026-12-10";

  it("takes the student's 'angemeldet' over everything else", () => {
    const state = examRegistration(exam("2027-02-08", "S100", { moduleStatus: "registered" }), window("open"), { kind: "absent", on: read });
    expect([state.registered, state.missing]).toEqual([true, false]);
  });

  it("takes Alma's registration as one, never for an interim test", () => {
    const b180 = exam("2027-01-30", "B180", { moduleStatus: "running" });
    expect(examRegistration(b180, window("open"), { kind: "registered", on: read })).toMatchObject({ registered: true, missing: false });
    const test = exam("2026-12-11", "B180", { interimTest: true, moduleStatus: "running" });
    expect(examRegistration(test, window("open"), { kind: "registered", on: read })).toMatchObject({ registered: false, alma: null });
  });

  it("says 'nicht angemeldet' only when Alma lists nothing for the module and the window has opened", () => {
    const b110 = exam("2027-02-06", "B110", { moduleStatus: "running" });
    const absent = { kind: "absent", on: read } as const;
    expect(examRegistration(b110, window("open"), absent).missing).toBe(true);
    expect(examRegistration(b110, window("closed"), absent).missing).toBe(true);
    expect(examRegistration(b110, window("upcoming"), absent).missing).toBe(false);
    expect(examRegistration(b110, window("open"), { kind: "status", text: "abgemeldet", on: read }).missing).toBe(false);
    expect(examRegistration(b110, window("open"), null).missing).toBe(false);
    expect(examRegistration(b110, null, absent).missing).toBe(false);
  });
});

describe("examReadiness", () => {
  const plan = { moduleCode: "S100", understood: 0.62, status: { kind: "behind", count: 2, thisWeek: [] } } as unknown as PlanModule;
  const deck = (moduleCode: string | null, counts: [number, number, number], paused = false): DeckRow => ({
    deck: { id: `${moduleCode}-${counts.join()}`, moduleCode, title: "Deck", paused } as Deck,
    cardCount: 100,
    newCount: counts[0],
    dueCount: counts[1],
    learningCount: counts[2],
    heldBack: 0,
    stage: "learning",
    learntCount: 0,
  });

  it("joins the module's plan with the cards due today in its decks", () => {
    expect(examReadiness("S100", [plan], [deck("S100", [5, 7, 2]), deck("S100", [0, 3, 0]), deck("B110", [9, 9, 9]), deck("S100", [4, 4, 4], true)])).toEqual({
      understood: 0.62,
      status: "behind",
      cards: 17,
    });
  });

  it("has cards without a plan, and nothing without either", () => {
    expect(examReadiness("B110", [plan], [deck("B110", [0, 4, 0])])).toEqual({ understood: null, status: null, cards: 4 });
    expect(examReadiness("E101", [plan], [deck("B110", [0, 4, 0])])).toBeNull();
  });
});

describe("examResults", () => {
  it("gives a module's result to its latest written exam only", () => {
    const main = exam("2027-02-06", "B110", { moduleStatus: "passed" });
    const resit = exam("2027-04-01", "B110", { moduleStatus: "passed", sitting: "resit" });
    const e101 = exam("2027-02-10", "E101", { moduleStatus: "failed" });
    const b180 = exam("2027-01-30", "B180", { moduleStatus: "running" });
    const results = examResults([main, e101, resit, b180]);
    expect([...results]).toEqual([
      [resit.event.id, "passed"],
      [e101.event.id, "failed"],
    ]);
  });
});

describe("examPills", () => {
  const open = { registered: false, alma: null, missing: false, window: null };

  it("shows the result once written, else the registration; the attempt only on an exam still ahead", () => {
    const s100 = exam("2027-02-08", "S100", { moduleStatus: "registered" });
    expect(examPills(s100, "S100 Mathe", { ...open, registered: true }, undefined, 2).map((p) => p.label)).toEqual(["angemeldet", "2. Versuch"]);
    const written = exam("2027-02-08", "S100", { moduleStatus: "failed", open: false, done: false });
    expect(examPills(written, "S100 Mathe", open, "failed", 2).map((p) => p.label)).toEqual(["nicht bestanden"]);
    expect(examPills(s100, "S100 Mathe", { ...open, missing: true }, undefined, 3)).toEqual([
      { label: "nicht angemeldet", tone: "warn" },
      { label: "3. Versuch", tone: "warn" },
    ]);
  });

  it("shows another status Alma gives in Alma's word, below a registration the student ticked", () => {
    const b180 = exam("2027-01-30", "B180", { moduleStatus: "running" });
    const status = { kind: "status", text: "nicht zugelassen", on: "2026-12-10" } as const;
    expect(examPills(b180, "B180 Jahresabschluss", { ...open, alma: status }, undefined, 1)).toEqual([{ label: "nicht zugelassen", tone: "warn" }]);
    expect(examPills(b180, "B180 Jahresabschluss", { ...open, alma: status, registered: true }, undefined, 1).map((p) => p.label)).toEqual(["angemeldet"]);
  });

  it("says 'Ergebnis offen' once a registered exam is written without a result, not 'angemeldet' (audit 05.12.)", () => {
    const written = exam("2027-02-08", "S100", { moduleStatus: "registered", open: false });
    expect(examPills(written, "S100 Mathe", { ...open, registered: true }, undefined, 1).map((p) => p.label)).toEqual(["Ergebnis offen"]);
    expect(examPills(written, "S100 Mathe", { ...open, registered: true }, "passed", 1).map((p) => p.label)).toEqual(["bestanden"]);
  });

  it("names an interim test only where its title doesn't, and never calls it registered", () => {
    const test = exam("2026-11-13", "S100", { interimTest: true, moduleStatus: "registered" });
    expect(examPills(test, "Zwischentest 1 S100 Mathe", { ...open, registered: true }, undefined, 2)).toEqual([]);
    expect(examPills(test, "S100 Mathematische Methoden", { ...open, registered: true }, undefined, 2).map((p) => p.label)).toEqual(["Zwischentest"]);
  });
});

describe("sharedPill", () => {
  const p = (label: string) => ({ label, tone: "good" as const });

  it("finds the pill every row of a group carries, so it goes to the group's header", () => {
    expect(sharedPill([[p("angemeldet"), p("2. Versuch")], [p("angemeldet")], [p("angemeldet")]])?.label).toBe("angemeldet");
    expect(sharedPill([[p("angemeldet")], [p("nicht angemeldet")]])).toBeNull();
    expect(sharedPill([[p("Zwischentest")]])).toBeNull();
    expect(sharedPill([])).toBeNull();
  });
});

describe("examPlace", () => {
  it("keeps the room and leaves what the date adds in brackets to the event", () => {
    expect(examPlace("Kupferbau, Hörsaal 25")).toBe("Kupferbau, Hörsaal 25");
    expect(examPlace("online in ILIAS (Prüfungsumgebung)")).toBe("online in ILIAS");
    expect(examPlace("Neue Aula (Festsaal) und Kupferbau")).toBe("Neue Aula (Festsaal) und Kupferbau");
    expect(examPlace("(wird bekanntgegeben)")).toBeNull();
    expect(examPlace("Raum folgt")).toBeNull();
    expect(examPlace("Räume folgen (nach Nachnamen)")).toBeNull();
    expect(examPlace(undefined)).toBeNull();
  });
});
