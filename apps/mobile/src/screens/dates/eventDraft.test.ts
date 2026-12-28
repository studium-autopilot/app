import { describe, expect, it } from "vitest";
import type { StudyEvent } from "@studium-autopilot/core";
import { onlyEdited } from "../../runtime/formEdit";
import { draftOf, inputOf, WHEN } from "./eventDraft";

const TODAY = "2026-11-16";
const event = (patch: Partial<StudyEvent>) =>
  ({ id: "own:1", source: "own", title: "Lerngruppe", category: "event", start: "2026-11-20", ...patch }) as StudyEvent;

describe("Termin bearbeiten while another device changes the Termin", () => {
  it("saves a changed title and keeps the other device's room, time and note", () => {
    const opened = draftOf(event({ place: "Raum 1", startMinute: 600 }), "mit Skript", TODAY);
    const now = draftOf(event({ place: "Raum 9", startMinute: 660, endMinute: 720 }), "ohne Skript", TODAY);
    const typed = { ...opened, title: "Lerngruppe Makro" };
    expect(onlyEdited(inputOf(typed), inputOf(opened), inputOf(now), [WHEN])).toEqual({
      title: "Lerngruppe Makro",
      category: "event",
      start: "2026-11-20",
      startMinute: 660,
      endMinute: 720,
      place: "Raum 9",
      note: "ohne Skript",
    });
  });
});
