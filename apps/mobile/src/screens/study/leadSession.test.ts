import type { CourseSeries, Session, StudyEvent } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import type { FolderRow } from "../../state/documents";
import { sessionFolderOf } from "./leadSession";
import type { AgendaItem } from "./studyModel";

const folder = (id: string, date: string, startMinute: number) => ({ id, title: id, session: { date, startMinute, endMinute: startMinute + 90, endDate: null, topic: id } }) as FolderRow;
const lesson = (date: string, startMinute: number, ilias?: string): AgendaItem => ({
  kind: "session",
  series: { id: "s", kind: "lecture" } as CourseSeries,
  session: { date, startMinute, endMinute: startMinute + 90 } as Session,
  ...(ilias ? { ilias } : {}),
});
const deadline: AgendaItem = { kind: "event", event: { id: "e", start: "2026-11-30" } as StudyEvent };
// ILIAS has 10:15 for the timetable's 10:00.
const folders = [folder("Sitzung 7", "2026-11-23", 615), folder("Sitzung 8", "2026-11-30", 615)];

describe("the session folder a class leads into", () => {
  it("is the ILIAS session at the class's day and time, where the ILIAS calendar names the class", () => {
    expect(sessionFolderOf(lesson("2026-11-30", 600, "Sitzung 8: Komparative Statik"), folders)?.id).toBe("Sitzung 8");
    expect(sessionFolderOf(lesson("2026-11-30", 600), folders)).toBeNull();
    expect(sessionFolderOf(lesson("2026-12-07", 600, "Sitzung 9"), folders)).toBeNull();
    expect(sessionFolderOf(deadline, folders)).toBeNull();
  });
});
