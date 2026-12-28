import { describe, expect, it } from "vitest";
import type { StudyEvent } from "@studium-autopilot/core";
import { draftOf, editedInput } from "./eventDraft";

const TODAY = "2026-11-16";
const event = (patch: Partial<StudyEvent>) =>
  ({ id: "own:1", source: "own", title: "Lerngruppe", category: "event", start: "2026-11-20", ...patch }) as StudyEvent;

describe("Termin bearbeiten while another device changes the Termin", () => {
  it("saves a changed title and keeps the other device's room, time and note", () => {
    const opened = draftOf(event({ place: "Raum 1", startMinute: 600 }), "mit Skript", TODAY);
    const now = draftOf(event({ place: "Raum 9", startMinute: 660, endMinute: 720 }), "ohne Skript", TODAY);
    const typed = { ...opened, title: "Lerngruppe Makro" };
    expect(editedInput(typed, opened, now)).toEqual({
      title: "Lerngruppe Makro",
      category: "event",
      start: "2026-11-20",
      startMinute: 660,
      endMinute: 720,
      place: "Raum 9",
      note: "ohne Skript",
    });
  });

  it("gives the times the form of what the Termin became meanwhile: a deadline no end, an event one", () => {
    const [at, to] = [{ startMinute: 600 }, { startMinute: 600, endMinute: 690 }];
    const [asEvent, asDeadline] = [event(to), event({ ...at, category: "deadline" })];
    const save = (before: StudyEvent, after: StudyEvent) => {
      const opened = draftOf(before, "", TODAY);
      return editedInput({ ...opened, date: "2026-11-27" }, opened, draftOf(after, "", TODAY));
    };
    const deadline = save(asEvent, asDeadline);
    expect(deadline).toMatchObject({ category: "deadline", start: "2026-11-27", startMinute: 600 });
    expect(deadline).not.toHaveProperty("endMinute");
    expect(save(asDeadline, asEvent)).toMatchObject({ category: "event", start: "2026-11-27", ...to });
  });
});
