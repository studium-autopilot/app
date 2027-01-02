import { describe, expect, it } from "vitest";
import { isAllowedLink } from "../central/fields";
import { catalogOf } from "../study/catalog/degree";
import { OTHER_PROGRAMME } from "../study/catalog/other";
import { PROGRAMMES } from "../study/catalog/registry";
import { CONTACTS } from "./contacts";
import { CAMPUS_LINK_DOMAINS, campusDirectory } from "./directory";
import { STUDY_LINKS } from "./links";
import { PLACES, PORTALS } from "./places";
import type { WeeklySlot } from "./types";

const ids = (entries: readonly { id: string }[]) => entries.map((entry) => entry.id);

describe("campusDirectory", () => {
  it("gives a Wirtschaftswissenschaft student the Fachbereich's offices, buildings and pages with the university's", () => {
    const wiwi = campusDirectory("ecoba-po2023");
    expect(ids(wiwi.contacts)).toEqual(
      expect.arrayContaining(["studienfachberatung", "pruefungsamt", "studierendensekretariat"]),
    );
    expect(ids(wiwi.places)).toContain("nauklerstrasse-47");
    expect(ids(wiwi.links)).toContain("faq-bachelor");
    expect(ids(wiwi.portals)).toEqual(expect.arrayContaining(["fachbibliothek", "alma"]));
  });

  it("leaves another department's student only the university's entries, never the Fachbereich's", () => {
    const elsewhere = campusDirectory("bsc-unknown-po2030");
    const all = [...elsewhere.contacts, ...elsewhere.places, ...elsewhere.links, ...elsewhere.portals];
    expect(all.filter((entry) => entry.department !== undefined)).toEqual([]);
    expect(ids(elsewhere.contacts)).toEqual(
      expect.arrayContaining(["studierendensekretariat", "zentrale-studienberatung"]),
    );
    expect(ids(elsewhere.portals)).toEqual(expect.arrayContaining(["alma", "ilias"]));
  });

  it("returns department-scoped contacts (Studienfachberatung & Prüfungsamt), study links and places for every bundled programme", () => {
    const bundled = PROGRAMMES.filter((programme) => programme.id !== OTHER_PROGRAMME);
    expect(bundled.length).toBeGreaterThan(0);

    for (const programme of bundled) {
      const directory = campusDirectory(programme.id);
      const deptContacts = directory.contacts.filter((c) => c.department === programme.department);
      const deptLinks = directory.links.filter((l) => l.department === programme.department);
      const deptPlaces = directory.places.filter((p) => p.department === programme.department);

      expect(deptContacts.length, `${programme.id} (${programme.department}) contacts`).toBeGreaterThanOrEqual(2);
      expect(
        deptContacts.some((c) => c.id === "studienfachberatung" || c.id.endsWith("-studienfachberatung")),
        `${programme.id} has Studienfachberatung`,
      ).toBe(true);
      expect(
        deptContacts.some((c) => c.id === "pruefungsamt" || c.id.endsWith("-pruefungsamt")),
        `${programme.id} has Prüfungsamt`,
      ).toBe(true);
      expect(deptLinks.length, `${programme.id} (${programme.department}) links`).toBeGreaterThanOrEqual(1);
      expect(deptPlaces.length, `${programme.id} (${programme.department}) places`).toBeGreaterThanOrEqual(1);
    }
  });

  it("uses only allowed https URLs in every contact, link, place and portal", () => {
    const urls: { owner: string; url: string }[] = [];
    for (const contact of CONTACTS) {
      urls.push({ owner: `${contact.id}.web`, url: contact.web });
      urls.push({ owner: `${contact.id}.source`, url: contact.source.url });
      for (const hours of contact.hours) {
        if (hours.booking) urls.push({ owner: `${contact.id}.booking`, url: hours.booking });
      }
    }
    for (const entry of [...STUDY_LINKS, ...PORTALS]) {
      urls.push({ owner: `${entry.id}.url`, url: entry.url });
      urls.push({ owner: `${entry.id}.source`, url: entry.source.url });
    }
    for (const place of PLACES) {
      urls.push({ owner: `${place.id}.source`, url: place.source.url });
    }

    const rejected = urls.filter(({ url }) => !isAllowedLink(url, CAMPUS_LINK_DOMAINS));
    expect(rejected).toEqual([]);
  });

  it("never allowlists bare multi-tenant platforms like wordpress.com or github.io", () => {
    expect(isAllowedLink("https://evil.wordpress.com/", CAMPUS_LINK_DOMAINS)).toBe(false);
    expect(isAllowedLink("https://wordpress.com/", CAMPUS_LINK_DOMAINS)).toBe(false);
    expect(isAllowedLink("https://evil.github.io/", CAMPUS_LINK_DOMAINS)).toBe(false);
    expect(isAllowedLink("https://github.io/", CAMPUS_LINK_DOMAINS)).toBe(false);
    expect(isAllowedLink("https://fachschaftgermanistiktue.wordpress.com/", CAMPUS_LINK_DOMAINS)).toBe(true);
    expect(isAllowedLink("https://rhetnet.wordpress.com/", CAMPUS_LINK_DOMAINS)).toBe(true);
    expect(isAllowedLink("https://fs-linguistics.github.io/", CAMPUS_LINK_DOMAINS)).toBe(true);
  });

  it("keeps entry IDs globally unique within contacts, study links, places and portals", () => {
    for (const [label, list] of [
      ["CONTACTS", CONTACTS],
      ["STUDY_LINKS", STUDY_LINKS],
      ["PLACES", PLACES],
      ["PORTALS", PORTALS],
    ] as const) {
      const seen = new Set<string>();
      const dupes: string[] = [];
      for (const entry of list) {
        if (seen.has(entry.id)) dupes.push(entry.id);
        seen.add(entry.id);
      }
      expect(dupes, `duplicate IDs in ${label}`).toEqual([]);
    }
  });

  it("uses only department identifiers present in PROGRAMMES", () => {
    const knownDepartments = new Set(PROGRAMMES.map((programme) => programme.department));
    const all = [...CONTACTS, ...STUDY_LINKS, ...PLACES, ...PORTALS];
    const unknown = all
      .filter((entry) => entry.department !== undefined && !knownDepartments.has(entry.department))
      .map((entry) => `${entry.id}:${entry.department}`);
    expect(unknown).toEqual([]);
  });

  it("uses valid weekday and minute ranges in every WeeklySlot", () => {
    const checkSlot = (owner: string, slot: WeeklySlot) => {
      expect(Number.isInteger(slot.weekday), `${owner} weekday integer`).toBe(true);
      expect(slot.weekday, `${owner} weekday`).toBeGreaterThanOrEqual(1);
      expect(slot.weekday, `${owner} weekday`).toBeLessThanOrEqual(7);
      expect(slot.start, `${owner} start`).toBeGreaterThanOrEqual(0);
      expect(slot.start, `${owner} start`).toBeLessThan(1440);
      if (slot.end !== undefined) {
        expect(slot.end, `${owner} end > start`).toBeGreaterThan(slot.start);
        expect(slot.end, `${owner} end <= 1440`).toBeLessThanOrEqual(1440);
      }
    };

    for (const contact of CONTACTS) {
      for (const hours of contact.hours) {
        for (const slot of hours.slots) checkSlot(contact.id, slot);
      }
    }
    for (const place of PLACES) {
      for (const slot of place.hours ?? []) checkSlot(place.id, slot);
    }
  });

  it("does not leak B.A.-specific top-level email or phone to other degrees", () => {
    const ezwTeaching = campusDirectory("bed-bildungswissenschaften-po2015").contacts.find(
      (c) => c.id === "erziehungswissenschaft-studienfachberatung",
    );
    expect(ezwTeaching).toBeDefined();
    expect(ezwTeaching?.email).toBeUndefined();
    expect(ezwTeaching?.phone).toBeUndefined();
    expect(ezwTeaching?.hours.map((h) => h.email)).toEqual(["martin.harant@ife.uni-tuebingen.de"]);

    for (const id of ["ma-deutsche-literatur-po2022", "bed-deutsch-po2022"] as const) {
      const germ = campusDirectory(id).contacts.find((c) => c.id === "germanistik-studienfachberatung");
      expect(germ).toBeDefined();
      expect(germ?.email).toBeUndefined();
    }
  });

  it("scopes neuphilologie entries to M.A. Literatur- und Kulturtheorie without B.A. Internationale Literaturen", () => {
    const neuphil = campusDirectory("ma-literatur-und-kulturtheorie-po2022");
    const deptContacts = neuphil.contacts.filter((c) => c.department === "neuphilologie");
    const deptLinks = neuphil.links.filter((l) => l.department === "neuphilologie");
    expect(ids(deptContacts)).toEqual(["neuphilologie-studienfachberatung", "neuphilologie-pruefungsamt"]);
    expect(deptLinks.some((l) => l.url.includes("internationale-literaturen"))).toBe(false);
    expect(ids(deptLinks)).toContain("neuphilologie-master");
    expect(ids(deptLinks)).toContain("neuphilologie-downloads-master");
  });

  it("shows each education programme its own adviser and the person of the Prüfungsamt who looks after it", () => {
    const offices = (id: string) => {
      const { contacts } = campusDirectory(id);
      const own = contacts.filter(
        (c) => c.department !== undefined && /-(studienfachberatung|pruefungsamt)$/.test(c.id),
      );
      return own.map((c) => [c.id, ...(c.people ?? []).map((person) => person.name)]);
    };
    const ife = (suffix: string) => `erziehungswissenschaft-${suffix}studienfachberatung`;
    const jagiela = ["erziehungswissenschaft-pruefungsamt", "Weronika Jagiela"];
    const kratzer = ["erziehungswissenschaft-pruefungsamt", "Susanne Kratzer-Binder"];
    const bildung = [ife("bildung-"), "Lukas Ahlhaus, M.A.", "Dr. Laura Böckmann", "Flora Petrik"];
    const sozial = [ife("sozialpaedagogik-"), "Prof. Dr. Petra Bauer", "Prof. Dr. Barbara Stauber"];
    const schule = [ife("schulforschung-"), "Prof. Dr. Britta Kohler"];
    const offers: readonly (readonly [string, string[], string[]])[] = [
      ["ma-bildung-und-erziehung-kultur-politik-gesellschaft-po2017", jagiela, bildung],
      ["ma-erwachsenenbildung-weiterbildung-po2025", kratzer, [ife("erwachsenenbildung-"), "Dr. Sabine Digel"]],
      ["ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-po2025", jagiela, sozial],
      ["ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-teilzeit-po2025", jagiela, sozial],
      ["ma-schulforschung-und-schulentwicklung-teilzeit-po2012", kratzer, schule],
      ["ba-soziale-arbeit-und-weiterbildung-po2026", kratzer, [ife(""), "Thorsten Zachary"]],
    ];
    for (const [id, office, adviser] of offers) expect(offices(id).sort(), id).toEqual([office, adviser].sort());

    const ebpp = offices("bsc-empirische-bildungsforschung-und-paedagogische-psychologie-po2025");
    expect(ebpp.map(([id]) => id)).toEqual([
      "hector-institut-bachelor-studienfachberatung",
      "hector-institut-pruefungsamt",
    ]);
  });

  it("gives Schulpsychologie its own person at the Prüfungsamt, and the other programmes of the Fachbereich theirs", () => {
    const office = (id: string) => campusDirectory(id).contacts.filter((c) => c.id.endsWith("-pruefungsamt"));
    expect(office("msc-schulpsychologie-po2024").map((c) => c.email)).toEqual([
      "pruefungsamt.psychologie@uni-tuebingen.de",
    ]);
    for (const id of ["bsc-psychologie-po2026", "bsc-psychologie-polyvalent-po2021", "msc-psychologie-po2024"])
      expect(
        office(id).map((c) => c.email),
        id,
      ).toEqual(["pruefungsamt.psychologie2@uni-tuebingen.de"]);
    expect(office("msc-klinische-psychologie-und-psychotherapie-po2023")).toHaveLength(1);
  });

  it("does not encode non-weekly meetings such as chemie-fachschaft as WeeklySlots", () => {
    const chemie = campusDirectory("bsc-chemie-po2025").contacts.find((c) => c.id === "chemie-fachschaft");
    expect(chemie).toBeDefined();
    expect(chemie?.hours).toEqual([]);
    expect(chemie?.about).toContain("14-täglich");
    expect(chemie?.source.url).toContain("fachschaftssitzungen");

    const nonWeeklyPattern = /14-täg|zweiwöch|monatlich|biweekly|alle 2/i;
    const misleadingSlots = CONTACTS.flatMap((contact) =>
      contact.hours
        .filter((h) => h.slots.length > 0 && nonWeeklyPattern.test(`${h.room ?? ""} ${h.who ?? ""}`))
        .map((h) => `${contact.id}:${h.room ?? h.who ?? ""}`),
    );
    expect(misleadingSlots).toEqual([]);
  });

  it("includes WiWi contacts, Prüfungsamt people, links and buildings for composed degrees regardless of subject order", () => {
    const hfKunstNfBwl = catalogOf({
      programme: "hf-kunstgeschichte-po2020",
      parts: ["hf-kunstgeschichte-po2020", "nf-bwl-po2023"],
    });
    const minorDir = campusDirectory(hfKunstNfBwl);
    expect(ids(minorDir.contacts)).toEqual(
      expect.arrayContaining(["studienfachberatung", "pruefungsamt", "fachschaft"]),
    );
    expect(minorDir.contacts.find((c) => c.id === "pruefungsamt")?.people?.length).toBeGreaterThan(0);
    expect(ids(minorDir.places)).toContain("nauklerstrasse-47");
    expect(ids(minorDir.links)).toContain("faq-bachelor");
    expect(ids(minorDir.portals)).toContain("fachbibliothek");
    expect(
      campusDirectory("nf-bwl-po2023").contacts.find((c) => c.id === "pruefungsamt")?.people?.length,
    ).toBeGreaterThan(0);

    const geschWiwi = campusDirectory(
      catalogOf({ programme: "bed-geschichte-po2015", parts: ["bed-geschichte-po2015", "bed-wiwi-po2015"] }),
    );
    const wiwiGesch = campusDirectory(
      catalogOf({ programme: "bed-wiwi-po2015", parts: ["bed-wiwi-po2015", "bed-geschichte-po2015"] }),
    );
    expect(geschWiwi).toEqual(wiwiGesch);
    expect(ids(geschWiwi.contacts)).toEqual(expect.arrayContaining(["studienfachberatung", "pruefungsamt"]));
    expect(geschWiwi.contacts.find((c) => c.id === "studienfachberatung")?.hours.map((h) => h.audience)).toEqual([
      "teaching",
    ]);
    expect(ids(geschWiwi.links)).toEqual(expect.arrayContaining(["studienbeginn", "faq-bachelor", "faq-master"]));
  });
});
