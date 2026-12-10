import { describe, expect, it } from "vitest";
import { bundledCatalog, type Exam, type ModuleState, type StudyEvent } from "@studium-autopilot/core";
import { moduleRowParts } from "./moduleRowParts";
import type { ModuleItem } from "./studyModel";

const catalog = bundledCatalog();
const item = (code: string, state?: Omit<ModuleState, "code">): ModuleItem => {
  const module = catalog.modules.find((m) => m.code === code);
  if (!module) throw new Error(code);
  return { module, state: state ? { code, ...state } : undefined, semester: "WS 2026/27" };
};
const examOn = (date: string, fields: Partial<Exam> = {}): Exam => {
  const event: StudyEvent = {
    id: `exam-${date}`, source: "central", title: "Klausur", category: "exam", start: date, moduleCode: "S100", optional: false, estimated: false,
    resit: false, interimTest: false, cancelled: false,
  };
  return { event, moduleCode: "S100", date, sitting: "main", interimTest: false, estimated: false, done: false, open: true, ...fields };
};
/** As a reader sees it: no joiners or soft hyphens, no-break spaces as spaces. */
const JOINERS = new RegExp(`[${String.fromCharCode(0xad, 0x2060, 0x200b)}]`, "g");
const NO_BREAK_SPACES = new RegExp(`[${String.fromCharCode(0xa0, 0x202f)}]`, "g");
const plain = (text: string) => text.replace(JOINERS, "").replace(NO_BREAK_SPACES, " ");
const read = (parts: ReturnType<typeof moduleRowParts>) => ({
  title: plain(parts.title),
  states: parts.states.map((state) => `${plain(state.label)} (${state.tone ?? "neutral"})`),
  meta: parts.meta === undefined ? undefined : plain(parts.meta),
  value: parts.value,
  label: plain(parts.accessibilityLabel),
});
/** Everything the row says, on screen and to VoiceOver. */
const said = (parts: ReturnType<typeof moduleRowParts>) => {
  const r = read(parts);
  return [r.title, ...r.states, r.meta ?? "", r.value, r.label].join(" | ");
};
const NEWS = /\bneu\b|neue Fassung|Text geändert|geändert/;

describe("a module row of Studium, a page for planning (Philip, 05.12.)", () => {
  it("says the status, the exam as a plain date, OP and the full name, the ECTS on the right, and no document news", () => {
    const parts = moduleRowParts(item("S100", { status: "registered" }), { exam: { exam: examOn("2027-02-08"), today: "2026-11-16" }, orientation: true });
    expect(read(parts)).toEqual({
      title: "S100 Mathe",
      states: ["angemeldet (good)", "Prüfung Mo 08.02. (ink)"],
      meta: "OP · Mathematische Methoden der Wirtschaftswissenschaft",
      value: "6 ECTS",
      label: "S100 Mathematische Methoden der Wirtschaftswissenschaft, angemeldet, Prüfung Mo 08.02., Orientierungsprüfung, 6 ECTS",
    });
    expect(said(parts)).not.toMatch(NEWS);
    expect(said(parts)).not.toMatch(/in \d+ Tagen|morgen|heute/);
  });

  it("keeps the ECTS out of the meta line, so cutting or wrapping the name never takes them", () => {
    const parts = moduleRowParts(item("S100"), {});
    expect(read(parts)).toMatchObject({ states: [], meta: "Mathematische Methoden der Wirtschaftswissenschaft", value: "6 ECTS" });
    expect(parts.meta).not.toContain("ECTS");
  });

  it("leads the meta line with the ECTS at the accessibility sizes, where a column beside the text would break its words", () => {
    const parts = moduleRowParts(item("S100", { status: "registered" }), { orientation: true, largeText: true });
    expect(read(parts)).toMatchObject({ meta: "6 ECTS · OP · Mathematische Methoden der Wirtschaftswissenschaft", value: undefined });
    expect(read(parts).label).toContain("6 ECTS");
    // The name's long words may break at their syllables: the meta line is set in parts, without `Txt`'s hyphens.
    expect(parts.meta).toContain(String.fromCharCode(0xad));
  });

  it("puts a passed module's grade beside its status, the ECTS staying on the right", () => {
    expect(read(moduleRowParts(item("E130", { status: "passed", grade: 1.3 }), {}))).toMatchObject({
      states: ["bestanden (good)", "Note 1,3 (ink)"],
      value: "6 ECTS",
      label: "E130 Makroökonomik I, bestanden, Note 1,3, 6 ECTS",
    });
    // A grade entered for a module not passed yet isn't its grade.
    expect(read(moduleRowParts(item("E130", { status: "running", grade: 2.0 }), {})).states).toEqual(["läuft (info)"]);
  });

  it("says a resit, an estimated date and nothing for an exam that is over", () => {
    const today = "2026-11-16";
    expect(read(moduleRowParts(item("S100"), { exam: { exam: examOn("2027-04-06", { sitting: "resit", estimated: true }), today } })).states).toEqual([
      "Nachholprüfung Di 06.04. (ink)", "geschätzt (warn)",
    ]);
    expect(read(moduleRowParts(item("S100"), { exam: { exam: examOn("2026-11-15"), today } })).states).toEqual([]);
  });

  it("offers a module one may add with its ECTS, without a grade", () => {
    expect(read(moduleRowParts(item("B220", { status: "passed", grade: 1.0 }), { choosable: true }))).toMatchObject({ states: ["wählbar (info)"], value: "6 ECTS" });
  });
});
