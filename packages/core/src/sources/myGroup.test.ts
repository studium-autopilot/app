import { describe, expect, it } from "vitest";
import { groupLabel, matchMyGroup, parseGroupSlot, plainText, slotOfDates, type GroupOffer } from "./myGroup";

const SEMESTER = "WS 2026/27";
const offer = (seriesId: string, weekday: number, startMinute: number, room?: string): GroupOffer => ({
  seriesId,
  moduleCode: "X100",
  kind: "tutorial",
  semester: SEMESTER,
  weekday,
  startMinute,
  endMinute: startMinute + 90,
  ...(room ? { room } : {}),
});

const slotIn = (text: string) => parseGroupSlot(plainText(text))?.slot ?? null;

describe("parseGroupSlot", () => {
  it.each([
    [
      "Gruppe 4 - Mi. 8:00 - 10:00 - Hörsaal 1 (Vorname Nachname)",
      { weekday: 3, startMinute: 480, endMinute: 600, room: "1" },
    ],
    ["Tutorium 1 - Dienstag, 08:15 - 09: 45 Uhr", { weekday: 2, startMinute: 495, endMinute: 585 }],
    ["Gruppe 9: Mittwoch 14 - 16, E02 (Beispielbau)", { weekday: 3, startMinute: 840, endMinute: 960, room: "E2" }],
    ["Tutorial 2: Thursday 2 pm - 4 pm, Room 12", { weekday: 4, startMinute: 840, endMinute: 960, room: "12" }],
    ["Tutorial 2: Thursday 2 - 4 p.m., E02", { weekday: 4, startMinute: 840, endMinute: 960, room: "E2" }],
    ["Tutorial 2: Thursday 2 p.m., E02", { weekday: 4, startMinute: 840, room: "E2" }],
    ["Group 3, Tue 11 - 1 pm", { weekday: 2, startMinute: 660, endMinute: 780 }],
    ["Group 1 (Monday's tutor): Friday 10:15 to 11:45", { weekday: 5, startMinute: 615, endMinute: 705 }],
    ["Gruppe 2, Dienstag 10 Uhr, Hörsaal 11", { weekday: 2, startMinute: 600, room: "11" }],
    ["Gruppe 2, Dienstag ab 20.10., 10 Uhr", { weekday: 2, startMinute: 600 }],
    ["Gruppe 2, Dienstag, HS 21, 10 Uhr c.t.", { weekday: 2, startMinute: 600 }],
    ["Gruppe 2, Dienstag 10 Uhr bis 16.12.", { weekday: 2, startMinute: 600 }],
    // The German "am" is no a.m.
    ["Gruppe 2: Dienstag 10 - 12 am Beispielplatz", { weekday: 2, startMinute: 600, endMinute: 720 }],
    ["Gruppe 2: Montag 14 - 16 am Beispielplatz", { weekday: 1, startMinute: 840, endMinute: 960 }],
    ["Gruppe 2: Mittwoch, 14:15 am Beispielplatz", { weekday: 3, startMinute: 855 }],
    ["Group 2: Tuesday 10 am in room 5", { weekday: 2, startMinute: 600, room: "5" }],
    ["Group 2: Tuesday 8 - 10 a.m., E02", { weekday: 2, startMinute: 480, endMinute: 600, room: "E2" }],
  ])("reads %s", (text, slot) => {
    expect(slotIn(text)).toEqual(slot);
  });

  it.each([
    "Gruppe 3",
    "Gruppe Dienstag",
    "Dienstag, 14.10 - 16.12",
    "Dienstag, 20.10.",
    "Dienstag 8 - 10 und Freitag 12 - 14",
    "Dienstag 8 Uhr oder 10 Uhr",
    "Dienstag 8 oder 10 Uhr",
    "Dienstag 8/10 Uhr",
    "Dienstag 10 Uhr oder 12",
    "Dienstag 8 - 13 Uhr",
    "Dienstag 8 c.t. - 13 Uhr",
    "Dienstag 8 Uhr - 13",
    "Dienstag 8 Uhr - 13.10 Uhr",
    "Dienstag 8 Uhr - 13.20",
    "Dienstag 8:00 - 13:00 Uhr",
    "Dienstag 14.10 - 19.15 Uhr",
    "Di/Do 10 Uhr",
    "Di und Donnerstag 10 - 12",
    "Mo, Mi, Fr 8 - 10 Uhr",
    "Dienstag Raum 10.15",
    "Tuesday, Room 10.15",
  ])("doesn't guess from %s", (text) => {
    expect(slotIn(text)).toBeNull();
  });
});

it("tells two groups at one time apart by a room without its word", () => {
  const offers = [offer("a", 3, 855, "Hörsaal Beispielstr. 001"), offer("b", 3, 855, "Seminarraum E 02 (Beispielbau)")];
  const slot = slotIn("Gruppe 9: Mittwoch 14 - 16, E02 (Beispielbau)");
  expect(matchMyGroup(slot, "X100", SEMESTER, offers)).toEqual({ kind: "matched", seriesId: "b" });
});

it("reads past a long line of dashes at once", () => {
  expect(slotIn(`Dienstag 10 - 12 ${"-".repeat(20_000)}!`)).toEqual({ weekday: 2, startMinute: 600, endMinute: 720 });
});

it("takes the slot most of a group's sessions share, and none from a single or a split run", () => {
  const at = (date: string, startMinute = 615) => ({ date, startMinute, endMinute: startMinute + 90 });
  const slot = { weekday: 2, startMinute: 615, endMinute: 705 };
  const weekly = [at("2026-10-20"), at("2026-10-27"), at("2026-11-03")];
  expect(slotOfDates([...weekly, at("2026-11-11", 855), at("2026-11-18", 855)])).toEqual(slot);
  expect(slotOfDates(weekly.slice(1))).toBeNull();
  expect(slotOfDates([...weekly, at("2026-10-22"), at("2026-10-29"), at("2026-11-05")])).toBeNull();
});

it("names a group as ILIAS does, the number first or last", () => {
  expect(["Gruppe 4: Dienstag", "04 - Tutorium: Donnerstag 8 - 10", "Tutorium", "10 - 12 Uhr"].map(groupLabel)).toEqual(
    ["Gruppe 4", "Tutorium 4", null, null],
  );
});
