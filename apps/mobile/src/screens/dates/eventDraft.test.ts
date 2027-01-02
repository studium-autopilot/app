import { describe, expect, it } from "vitest";
import type { StudyEvent } from "@studium-autopilot/core";
import { defaultEnd, draftOf, editedInput, newDraft } from "./eventDraft";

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

  it("keeps the other device's day and times when only the category was changed here, in either direction", () => {
    const moved = { start: "2026-11-27", startMinute: 840, endMinute: 930 };
    const asEvent = event({ startMinute: 600, endMinute: 690 });
    const opened = draftOf(asEvent, "", TODAY);
    const deadline = editedInput({ ...opened, category: "deadline" }, opened, draftOf(event(moved), "", TODAY));
    expect(deadline).toMatchObject({ category: "deadline", start: "2026-11-27", startMinute: 840 });
    expect(deadline).not.toHaveProperty("endMinute");
    const due = draftOf(event({ startMinute: 600, category: "deadline" }), "", TODAY);
    const now = draftOf(event({ start: "2026-11-27", startMinute: 840, category: "deadline" }), "", TODAY);
    expect(editedInput({ ...due, category: "event" }, due, now)).toMatchObject({ category: "event", ...moved });
    // A changed end is an edit of the times.
    expect(editedInput({ ...opened, to: 720 }, opened, draftOf(event(moved), "", TODAY))).toMatchObject({
      start: "2026-11-20",
      startMinute: 600,
      endMinute: 720,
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

describe("Neuer Termin", () => {
  it("is a deadline on its day, or an event from the free time it was started from", () => {
    expect(newDraft(TODAY, undefined)).toMatchObject({ category: "deadline", date: TODAY, from: null, to: null });
    expect(newDraft(TODAY, 600)).toMatchObject({ category: "event", date: TODAY, from: 600, to: 690 });
  });

  it("ends on its own day however late it begins", () => {
    expect(newDraft(TODAY, 1380).to).toBe(1439);
    expect(defaultEnd(1380)).toBe(1439);
    const late = draftOf(event({ startMinute: 1380, endMinute: 1470 }), "", TODAY);
    expect(editedInput({ ...late, title: "Neu" }, late, late)).toMatchObject({ startMinute: 1380, endMinute: 1439 });
  });
});

it("an event at 23:59 has no end, which the form could only reject", () => {
  expect(newDraft(TODAY, 1439)).toMatchObject({ from: 1439, to: null });
  const late = draftOf(event({ startMinute: 1439, endMinute: 1529 }), "", TODAY);
  expect(late.to).toBeNull();
  const saved = editedInput({ ...late, title: "Neu" }, late, late);
  expect(saved.startMinute).toBe(1439);
  expect(saved.endMinute).toBeUndefined();
});
