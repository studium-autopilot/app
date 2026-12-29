import { campusDirectory, type Contact, type OfficeHours, type Place } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { byOwner, contactStatus, placeStatus } from "./openingStatus";

const address = { street: "Musterstraße 1", postcode: "72074", city: "Tübingen" };
const source = { url: "https://uni-tuebingen.de/", checked: "2026-11-11" };
const office = (...hours: OfficeHours[]): Contact => ({
  id: "office",
  name: "Büro",
  about: "Fragen",
  address,
  hours,
  web: source.url,
  source,
});
const at = (date: string, clock: string) => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return { date, minute: h * 60 + m };
};
/** Monday, 16 November 2026. */
const MONDAY = "2026-11-16";
const slot = (weekday: number, start: number, end?: number) =>
  end === undefined ? { weekday, start: start * 60 } : { weekday, start: start * 60, end: end * 60 };

describe("contactStatus", () => {
  const counter = office({ kind: "counter", slots: [slot(1, 10, 12), slot(4, 10, 12)] });

  it("says until when an office is open, from when today, and when next", () => {
    expect(contactStatus(counter, at(MONDAY, "10:30"))).toMatchObject({ state: "now", text: "jetzt bis 12:00" });
    expect(contactStatus(counter, at(MONDAY, "9:00"))).toMatchObject({ state: "today", text: "heute ab 10:00" });
    expect(contactStatus(counter, at(MONDAY, "12:00"))).toMatchObject({ state: "later", text: "Do ab 10:00" });
    expect(contactStatus(counter, at("2026-11-18", "9:00"))).toMatchObject({ state: "later", text: "morgen ab 10:00" });
  });

  it("puts an open door before an open phone line, and says when hours are on the phone", () => {
    const both = office({ kind: "phone", slots: [slot(1, 9, 13)] }, { kind: "walkIn", slots: [slot(1, 10, 12)] });
    expect(contactStatus(both, at(MONDAY, "10:30"))).toMatchObject({ phone: false, text: "jetzt bis 12:00" });
    expect(contactStatus(both, at(MONDAY, "9:30"))).toMatchObject({
      phone: true,
      text: "jetzt bis 13:00",
      spoken: "jetzt telefonisch bis 13:00",
    });
  });

  it("never calls an office open on a public holiday or on 24 and 31 December", () => {
    const daily = office({ kind: "walkIn", slots: [1, 2, 3, 4, 5].map((day) => slot(day, 9, 12)) });
    for (const day of ["2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01", "2027-01-06"])
      expect(contactStatus(daily, at(day, "10:00"))?.state, day).toBe("later");
    // The Thursday and Friday are closed: the next opening is Monday's.
    expect(contactStatus(daily, at("2026-12-23", "13:00"))?.text).toBe("Mo ab 09:00");
  });

  it("knows a meeting without an end only until it starts, and nothing without hours", () => {
    const meeting = office({ kind: "meeting", slots: [slot(1, 20)] });
    expect(contactStatus(meeting, at(MONDAY, "10:30"))?.text).toBe("heute ab 20:00");
    expect(contactStatus(meeting, at(MONDAY, "20:30"))).toBeNull();
    expect(contactStatus(office({ kind: "mail", slots: [] }), at(MONDAY, "10:30"))).toBeNull();
  });

  it("does not report a fortnightly meeting, which the data has without weekly hours", () => {
    const chemie = campusDirectory("bsc-chemie-po2025").contacts.find((c) => c.id === "chemie-fachschaft");
    expect(chemie).toBeDefined();
    expect(contactStatus(chemie!, at("2026-12-23", "10:00"))).toBeNull();
  });
});

describe("placeStatus", () => {
  it("closes the library at 24:00, not at 23:59", () => {
    const library: Place = { id: "ub", name: "UB", about: "", address, hours: [slot(1, 8, 24)], source };
    expect(placeStatus(library, at(MONDAY, "22:00"))?.text).toBe("jetzt bis 24:00");
  });
});

describe("byOwner", () => {
  const of = (id: string, department?: string) => (department ? { id, department } : { id });

  it("puts the student's own subject before the university, and drops an empty group", () => {
    const groups = byOwner([of("zsb"), of("amt", "wiwi")]);
    expect(groups.map((g) => [g.label, g.entries.map((e) => e.id)])).toEqual([
      ["Dein Fach", ["amt"]],
      ["Universität", ["zsb"]],
    ]);
    expect(byOwner([of("zsb")]).map((g) => g.label)).toEqual(["Universität"]);
  });

  it("speaks of several subjects where the degree has them", () => {
    expect(byOwner([of("a", "chemie"), of("b", "biologie")])[0]?.label).toBe("Deine Fächer");
  });

  it("loses no office, page or place of any real directory", () => {
    const { contacts, places } = campusDirectory("bsc-informatik-po2021");
    expect(byOwner(contacts).flatMap((g) => g.entries)).toHaveLength(contacts.length);
    expect(byOwner(places).flatMap((g) => g.entries)).toHaveLength(places.length);
  });
});
