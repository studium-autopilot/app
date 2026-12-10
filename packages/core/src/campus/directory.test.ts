import { describe, expect, it } from "vitest";
import { isAllowedLink } from "../central/fields";
import { isIsoDate } from "../time/isoDate";
import { CONTACTS } from "./contacts";
import { CAMPUS_LINK_DOMAINS, campusDirectory, groupSlots } from "./directory";
import { STUDY_LINKS } from "./links";
import { PLACES, PORTALS } from "./places";
import type { WeeklySlot } from "./types";

const ALL_SLOTS: WeeklySlot[] = [
  ...CONTACTS.flatMap((c) => c.hours.flatMap((h) => h.slots)),
  ...PLACES.flatMap((p) => p.hours ?? []),
];

describe("the bundled directory", () => {
  it("links only to the allowed hosts, over https", () => {
    const links = [
      ...CONTACTS.flatMap((c) => [c.web, c.source.url, ...c.hours.flatMap((h) => (h.booking ? [h.booking] : []))]),
      ...PLACES.map((p) => p.source.url),
      ...[...STUDY_LINKS, ...PORTALS].flatMap((p) => [p.url, p.source.url]),
    ];
    expect(links.filter((url) => !isAllowedLink(url, CAMPUS_LINK_DOMAINS))).toEqual([]);
  });

  it("names the page and the day every entry was checked", () => {
    for (const entry of [...CONTACTS, ...PLACES, ...STUDY_LINKS, ...PORTALS]) {
      expect(entry.source.url).toMatch(/^https:\/\//);
      expect(isIsoDate(entry.source.checked)).toBe(true);
    }
  });

  it("has unique ids", () => {
    for (const list of [CONTACTS, PLACES, STUDY_LINKS, PORTALS]) expect(new Set(list.map((e) => e.id)).size).toBe(list.length);
  });

  it("has real weekdays and times", () => {
    for (const slot of ALL_SLOTS) {
      expect(slot.weekday).toBeGreaterThanOrEqual(1);
      expect(slot.weekday).toBeLessThanOrEqual(7);
      if (slot.end !== undefined) {
        expect(slot.end).toBeGreaterThan(slot.start);
        expect(slot.end).toBeLessThanOrEqual(24 * 60);
      }
    }
  });

  it("writes mail hours only with somewhere to write to", () => {
    for (const contact of CONTACTS) {
      for (const hours of contact.hours.filter((h) => h.kind === "mail")) {
        expect(Boolean(hours.email || contact.email || contact.people?.some((p) => p.email))).toBe(true);
      }
    }
  });
});

describe("campusDirectory", () => {
  const advice = (programme: string) => campusDirectory(programme).contacts.find((c) => c.id === "studienfachberatung");

  it("shows a Bachelor student the Bachelor hours and a Master student the Master hours", () => {
    expect(advice("ecoba-po2023")?.hours.map((h) => h.audience)).toEqual(["bachelor"]);
    expect(advice("msc-economics-po2023")?.hours.map((h) => h.audience)).toEqual(["master"]);
  });

  it("sends Lehramt students to the Lehramt mailbox and a Nebenfach student to the Bachelor hours", () => {
    expect(advice("bed-wiwi-po2015")?.hours).toEqual([expect.objectContaining({ kind: "mail", email: "widi@wiwi.uni-tuebingen.de" })]);
    expect(advice("nf-vwl-po2023")?.hours.map((h) => h.audience)).toEqual(["bachelor"]);
  });

  it("names the Prüfungsamt's people only to the degrees they serve, and keeps its counter for everyone", () => {
    const office = (programme: string) => campusDirectory(programme).contacts.find((c) => c.id === "pruefungsamt");
    expect(office("ecoba-po2023")?.people?.map((p) => p.name)).toEqual(["Rainer Bauer", "Ann-Kathrin Münsinger", "Daniela Junk"]);
    expect(office("med-wirtschaftswissenschaft-po2018")?.people).toEqual([]);
    expect(office("med-wirtschaftswissenschaft-po2018")?.hours.map((h) => h.kind)).toEqual(["counter", "mail"]);
  });

  it("links each degree to its own pages of the Fachbereich, and Lehramt to the Bachelor's and the Master's", () => {
    const links = (programme: string) => campusDirectory(programme).links.map((l) => l.id);
    expect(links("ecoba-po2023")).toEqual(expect.arrayContaining(["studienbeginn-bachelor", "faq-bachelor", "downloads-bachelor", "aktuelles"]));
    expect(links("ecoba-po2023")).not.toContain("faq-master");
    expect(links("msc-economics-po2023")).toEqual(expect.arrayContaining(["studienbeginn-master", "faq-master", "downloads-master"]));
    expect(links("msc-economics-po2023")).not.toContain("faq-bachelor");
    expect(links("bed-wiwi-po2015")).toEqual(expect.arrayContaining(["studienbeginn", "faq-bachelor", "faq-master"]));
  });

  it("treats an unknown programme as a Bachelor", () => {
    expect(advice("no-such-programme")?.hours.map((h) => h.audience)).toEqual(["bachelor"]);
  });
});

describe("groupSlots", () => {
  it("joins days with the same hours, in weekday order", () => {
    const slots: WeeklySlot[] = [
      { weekday: 4, start: 520, end: 680 },
      { weekday: 3, start: 600, end: 720 },
      { weekday: 2, start: 600, end: 720 },
    ];
    expect(groupSlots(slots)).toEqual([
      { weekdays: [2, 3], start: 600, end: 720 },
      { weekdays: [4], start: 520, end: 680 },
    ]);
  });

  it("keeps a meeting without an end apart from a slot with one", () => {
    expect(groupSlots([{ weekday: 1, start: 1215 }, { weekday: 2, start: 1215, end: 1300 }])).toEqual([
      { weekdays: [1], start: 1215 },
      { weekdays: [2], start: 1215, end: 1300 },
    ]);
  });
});
