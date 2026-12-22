/**
 * The exam periods (`pruefungsphasen`) of `semester.json` v1 → the study model's `ExamPeriod`. Only this list is read: semesters,
 * breaks and days off come from the semester calendar bundled with the app (`publishedCalendar`).
 */
import * as v from "valibot";
import type { ExamPeriod } from "../../study/semester/calendar";
import { contractDate, departmentRef, optionalLine, semesterName } from "../fields";
import { parseListFile, type ListParse } from "../listFile";

const examPeriodSchema = v.pipe(
  v.object(
    {
      art: v.picklist(["Haupttermin", "Nachholtermin"], "sitting"),
      semester: semesterName,
      von: contractDate,
      bis: contractDate,
      status: v.picklist(["offiziell", "geschätzt"], "status"),
      hinweis: optionalLine(200),
      fachbereich: departmentRef,
    },
    "not-object",
  ),
  v.check((p) => p.bis >= p.von, "end-before-start"),
  v.transform((p): ExamPeriod => ({
    semester: p.semester,
    sitting: p.art === "Haupttermin" ? "main" : "resit",
    start: p.von,
    end: p.bis,
    estimated: p.status === "geschätzt",
    ...(p.fachbereich ? { department: p.fachbereich } : {}),
  })),
);

export function parseExamPeriods(semesterJson: unknown): ListParse<ExamPeriod> {
  return parseListFile(semesterJson, { key: "pruefungsphasen", maxEntries: 1000, entry: examPeriodSchema });
}
