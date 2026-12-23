import { describe, expect, it } from "vitest";
import { isMandatory } from "../exams/reminders";
import { deadline, studyData } from "../testFixtures";
import { dashboardTiles } from "./dashboard";

describe("Heute's next deadline", () => {
  it("is the next one that is mandatory by the rule of the notifications and of Termine's Pflicht", () => {
    const events = [
      deadline("2026-11-17", "Bewerbung Stipendium", { topic: "scholarshipsAbroad" }),
      deadline("2026-11-19", "Freiwillige Abgabe", { topic: "required", optional: true }),
      deadline("2026-11-20", "Abgabe aus ILIAS", { source: "ilias", topic: "ilias" }),
      deadline("2026-11-21", "Frist ohne Thema"),
      deadline("2026-11-22", "Vortrag ohne Thema", { category: "event" }),
    ];
    expect(events.map(isMandatory)).toEqual([false, false, true, true, false]);
    expect(dashboardTiles(studyData({ events }), "2026-11-16").nextDeadline?.event.title).toBe("Abgabe aus ILIAS");
  });
});
