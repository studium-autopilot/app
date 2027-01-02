import { describe, expect, it } from "vitest";
import empty from "../../fixtures/alma/enrollments-empty.html?raw";
import exam from "../../fixtures/alma/enrollments-exam.html?raw";
import anonymous from "../../fixtures/alma/start-anonymous.html?raw";
import { parseHtml } from "../html/tree";
import { readEnrollments } from "./enrollments";

const RESULT_END = '<div id="j_id_6w_ao_a_1"';
const CAPTION = "Prüfung: B709-3 Tafotubidigemok";
const STATUS = '<span class="textBold">zugelassen \n</span>';

describe("Alma's page Belegungen", () => {
  it("reads the real empty list: nothing registered in the semester the page shows", () => {
    expect(readEnrollments(parseHtml(empty))).toMatchObject({
      kind: "ok",
      value: { kind: "none", semester: "WS 2026/27" },
    });
    const summer = empty.replaceAll("Wintersemester 2026/27", "Sommersemester 2027");
    expect(readEnrollments(parseHtml(summer))).toMatchObject({ kind: "ok", value: { semester: "SS 2027" } });
    const strange = empty.replaceAll("Wintersemester 2026/27", "Semester 2026");
    expect(readEnrollments(parseHtml(strange))).toMatchObject({ kind: "ok", value: { semester: null } });
  });

  it("reads the real page with an exam registration (anonymised): the exam, its status, semester and day", () => {
    const read = readEnrollments(parseHtml(exam));
    expect(read).toEqual({
      kind: "ok",
      value: {
        kind: "entries",
        semester: "WS 2040/41",
        exams: [
          {
            title: "B709-3 Tafotubidigemok",
            moduleCode: "B709",
            status: "admitted",
            statusText: "zugelassen",
            semester: "WS 2040/41",
            dates: ["2041-03-14"],
            form: "Klausur",
          },
        ],
        others: [],
      },
      signature: expect.stringMatching(/;units=1;exams=1;others=0$/),
    });
    expect(read.signature).not.toMatch(/B709|Tafotubidigemok|2040/);
  });

  it("tells 'angemeldet' from 'zugelassen' and keeps any other status word as Alma writes it", () => {
    const registered = readEnrollments(parseHtml(exam.replace(STATUS, '<span class="textBold">angemeldet</span>')));
    expect(registered).toMatchObject({
      kind: "ok",
      value: { exams: [{ status: "registered", statusText: "angemeldet" }] },
    });
    const other = readEnrollments(parseHtml(exam.replace(STATUS, '<span class="textBold">nicht zugelassen</span>')));
    expect(other).toMatchObject({
      kind: "ok",
      value: { exams: [{ status: "other", statusText: "nicht zugelassen" }] },
    });
  });

  it("keeps a unit it doesn't know, and an exam whose row lacks the status, under its caption: never dropped, never an exam state", () => {
    const course = readEnrollments(parseHtml(exam.replace(CAPTION, "Veranstaltung: Kolloquium Beispiel")));
    expect(course).toMatchObject({
      kind: "ok",
      value: { kind: "entries", exams: [], others: [{ title: "Veranstaltung: Kolloquium Beispiel" }] },
    });
    expect(course.signature).toMatch(/;exams=0;others=1$/);
    const noStatus = readEnrollments(parseHtml(exam.replace("Ihr aktueller Status:", "Ihr Stand:")));
    expect(noStatus).toMatchObject({ kind: "ok", value: { exams: [], others: [{ title: CAPTION }] } });
  });

  it("reads the form Alma names for the day, and none where the row names two", () => {
    const FORM = "<div>Prüfungsform: Klausur</div>";
    const formOf = (html: string) => {
      const read = readEnrollments(parseHtml(html));
      return read.kind === "ok" && read.value.kind === "entries" ? read.value.exams[0]?.form : null;
    };
    expect(formOf(exam.replace(FORM, "<div>Prüfungsform: Hausarbeit</div>"))).toBe("Hausarbeit");
    expect(formOf(exam.replace(FORM, ""))).toBeUndefined();
    expect(formOf(exam.replace(FORM, `${FORM}<div>Prüfungsform: Hausarbeit</div>`))).toBeUndefined();
  });

  it("reads a semester or day it doesn't know as none, never as a guess", () => {
    const read = readEnrollments(parseHtml(exam.replace("WiSe 2040", "Winter 2040").replace("14.03.41", "31.02.41")));
    expect(read).toMatchObject({ kind: "ok", value: { exams: [{ semester: null, dates: [] }] } });
  });

  it("calls a table outside Alma's units, or the units beside 'nothing registered', unknown", () => {
    const withTable = empty.replace(
      RESULT_END,
      `<table><tr><td>Prüfung: X100 Beispiel</td><td>angemeldet</td></tr></table>${RESULT_END}`,
    );
    expect(withTable).not.toBe(empty);
    expect(readEnrollments(parseHtml(withTable))).toMatchObject({
      kind: "unknown",
      signature: expect.stringContaining("entries"),
    });
    const otherWords = empty.replace(
      "Sie haben bisher keine Veranstaltungen belegt",
      "Sie haben Veranstaltungen belegt",
    );
    expect(readEnrollments(parseHtml(otherWords)).kind).toBe("unknown");
    const both = exam.replace(
      "Sie haben bisher keine Veranstaltungen belegt.",
      "Sie haben bisher keine Veranstaltungen belegt und keine Prüfungen angemeldet.",
    );
    expect(readEnrollments(parseHtml(both)).kind).toBe("unknown");
    const loose = exam.replace(
      '<div class="clearer"></div><table id=',
      '<table><tr><td>x</td></tr></table><div class="clearer"></div><table id=',
    );
    expect(loose).not.toBe(exam);
    expect(readEnrollments(parseHtml(loose)).kind).toBe("ok");
    const outside = exam.replace(
      "Sie haben bisher keine Veranstaltungen belegt.</div>",
      "Sie haben bisher keine Veranstaltungen belegt.</div><table><tr><td>x</td></tr></table>",
    );
    expect(outside).not.toBe(exam);
    expect(readEnrollments(parseHtml(outside)).kind).toBe("unknown");
  });

  it("knows the login page and a page without the results", () => {
    expect(readEnrollments(parseHtml(anonymous)).kind).toBe("login");
    expect(readEnrollments(parseHtml(empty.split("termResult").join("otherResult"))).kind).toBe("unknown");
    expect(readEnrollments(parseHtml(exam.split("termResult").join("otherResult"))).kind).toBe("unknown");
  });
});
