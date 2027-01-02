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

  it("gives each Informatik, maths and physics programme its own adviser and exam office, and no other programme's", () => {
    const department = (id: Parameters<typeof campusDirectory>[0], suffix: string) =>
      campusDirectory(id).contacts.filter((c) => c.department !== undefined && c.id.endsWith(suffix));
    /** Where the card's own mail button writes: an hour's address before the contact's. */
    const mail = (id: Parameters<typeof campusDirectory>[0], suffix: string) =>
      department(id, suffix).map((c) => c.hours.find((h) => h.email)?.email ?? c.email);
    const people = (id: Parameters<typeof campusDirectory>[0], suffix: string) =>
      department(id, suffix).flatMap((c) => (c.people ?? []).map((p) => `${p.name}, ${p.email ?? ""}`));

    for (const po of ["msc-kognitionswissenschaft-po2022", "msc-kognitionswissenschaft-po2018"] as const) {
      expect(mail(po, "-studienfachberatung")).toEqual(["studienberatung@kogwis.uni-tuebingen.de"]);
      expect(people(po, "-pruefungsamt")).toEqual([
        "Claudia Döring, pruefungsamt.kognitionswissenschaft@uni-tuebingen.de",
      ]);
    }
    for (const id of ["bsc-medizininformatik-po2021", "msc-medizininformatik-po2021"] as const) {
      expect(mail(id, "-studienfachberatung")).toEqual(["medizininformatik@uni-tuebingen.de"]);
      expect(people(id, "-pruefungsamt")).toEqual([
        "Susanne Mischorr, pruefungsamt.medizininformatik@uni-tuebingen.de",
      ]);
      expect(ids(campusDirectory(id).contacts)).not.toContain("informatik-fachschaft-kogni");
    }
    expect(people("bsc-medizininformatik-po2021", "-studienfachberatung").join()).toContain("Prof. Walter");
    expect(people("msc-medizininformatik-po2021", "-studienfachberatung").join()).toContain("Prof. Pfeifer");
    expect(people("msc-medieninformatik-po2021", "-pruefungsamt")).toEqual([
      "Susanne Mischorr, pruefungsamt.medieninformatik@uni-tuebingen.de",
    ]);
    // A Nebenfach of 60 CP goes to the Bachelor's office and to the Informatik's advisers, whatever the Hauptfach is.
    const minor = catalogOf({
      programme: "hf-politikwissenschaft-po2024",
      parts: ["hf-politikwissenschaft-po2024", "nf-informatik-po2021"],
    });
    const office = campusDirectory(minor).contacts.find((c) => c.id === "informatik-pruefungsamt");
    expect(office?.people?.map((p) => p.name)).toEqual(["Manuela Wieder"]);
    expect(office?.hours.map((h) => h.kind)).toEqual(["counter", "appointment"]);
    const advice = campusDirectory(minor).contacts.find((c) => c.id === "informatik-studienfachberatung");
    expect(advice?.people?.map((p) => p.name)).toEqual(["Paul Stahl", "Marcel Schoch"]);
    expect(people("msc-machine-learning-po2021", "-studienfachberatung").join()).toMatch(/^Prof. Hein.*Marcel Schoch/);

    expect(mail("msc-mathematical-physics-po2026", "-mmp-studienfachberatung")).toEqual(["mmp@math.uni-tuebingen.de"]);
    expect(ids(campusDirectory("msc-mathematik-po2026").contacts)).not.toContain("mathematik-mmp-studienfachberatung");
    // The coordinator sits in the C-Bau, not in the D-Bau with the advisers of B.Sc. and M.Sc. Physik.
    expect(
      department("msc-astro-and-particle-physics-po2017", "-studienfachberatung").map((c) => c.address?.street),
    ).toEqual(["Auf der Morgenstelle 10"]);
    expect(ids(department("msc-physik-po2025", "-studienfachberatung"))).toEqual(["physik-studienfachberatung"]);
  });

  it("gives each Nano-Science degree its own coordinator, in the building they sit in, and both the same offices", () => {
    const own = (id: Parameters<typeof campusDirectory>[0]) =>
      campusDirectory(id).contacts.filter((c) => c.department === "nano-science");
    const advice = (id: Parameters<typeof campusDirectory>[0]) =>
      own(id)
        .filter((c) => c.id.endsWith("-studienfachberatung"))
        .map((c) => [c.people?.[0]?.name, c.address?.street]);
    for (const po of ["bsc-nano-science-po2025", "bsc-nano-science-po2018"] as const)
      expect(advice(po)).toEqual([["Dr. Anita Jannasch", "Auf der Morgenstelle 32"]]);
    for (const po of ["msc-nano-science-po2025", "msc-nano-science-po2014"] as const)
      expect(advice(po)).toEqual([["Dr. Claudio Schrenk", "Auf der Morgenstelle 18"]]);
    expect(ids(own("bsc-nano-science-po2025"))).not.toContain("nano-science-independent-studies");
    expect(ids(own("msc-nano-science-po2025"))).not.toContain("nano-science-bachelorarbeit");
    for (const po of ["bsc-nano-science-po2025", "msc-nano-science-po2025"] as const)
      expect(own(po).find((c) => c.id === "nano-science-pruefungsamt")?.email).toBe(
        "pruefungsamt.nano-science@uni-tuebingen.de",
      );
  });

  it("gives each Lehramt student their own subject's adviser and pages, and NwT's only to NwT", () => {
    const advisers = (id: Parameters<typeof campusDirectory>[0], department: string) =>
      campusDirectory(id)
        .contacts.filter((c) => c.department === department && c.id.endsWith("-studienfachberatung"))
        .map((c) => `${c.email ?? ""}, ${c.address?.street}`);
    const nwt = "johannes.bleibel@uni-tuebingen.de, Auf der Morgenstelle 14";
    expect(advisers("bed-informatik-po2021", "informatik")).toEqual(["lehramt@inf.uni-tuebingen.de, Sand 14"]);
    expect(advisers("bsc-informatik-po2021", "informatik")).toEqual([
      "studienfachberatung@cs.uni-tuebingen.de, Sand 14",
    ]);
    expect(advisers("bed-nwt-po2015", "physik")).toContain(nwt);
    expect(advisers("med-nwt-po2025", "physik")).toContain(nwt);
    expect(advisers("bed-physik-po2015", "physik")).not.toContain(nwt);
    const nwtLinks = (id: Parameters<typeof campusDirectory>[0]) =>
      ids(campusDirectory(id).links).filter((link) => link.startsWith("physik-nwt"));
    expect(nwtLinks("bed-nwt-po2025")).toEqual(["physik-nwt-bachelor"]);
    expect(nwtLinks("med-nwt-po2018")).toEqual(["physik-nwt-master"]);
    expect(nwtLinks("bed-physik-po2015")).toEqual([]);
  });

  it("gives a B.Sc. Sportwissenschaft student only their own Profil's adviser, a Lehramt student theirs", () => {
    const sportFor = (id: Parameters<typeof campusDirectory>[0]) => {
      const contacts = campusDirectory(id).contacts.filter((c) => c.department === "sportwissenschaft");
      const advice = contacts.filter((c) => c.id.endsWith("-studienfachberatung"));
      const office = contacts.find((c) => c.id === "sportwissenschaft-pruefungsamt");
      return [
        ...advice.map((c) => `${c.people?.map((p) => p.name).join()}, ${c.address?.street}`),
        office?.people?.map((p) => p.phone).join(),
      ];
    };
    const bachelor = "+49 7071 29-72629";
    const ges = ["Sven Lange, Wilhelmstraße 124", bachelor];
    const management = ["PD Dr. Marcel Fahrner, Wächterstraße 67", bachelor];
    expect(sportFor("bsc-sportwissenschaft-gesundheitsfoerderung-po2026")).toEqual(ges);
    expect(sportFor("bsc-sportwissenschaft-gesundheitsfoerderung-po2018")).toEqual(ges);
    expect(sportFor("bsc-sportwissenschaft-sportmanagement-po2026")).toEqual(management);
    expect(sportFor("bsc-sportwissenschaft-sportmanagement-po2018")).toEqual(management);
    expect(sportFor("bsc-sportwissenschaft-medien-und-kommunikation-po2026")).toEqual([
      "Dr. Verena Burk, Wächterstraße 67",
      bachelor,
    ]);
    expect(sportFor("bsc-sportwissenschaft-coaching-im-sport-po2026")).toEqual(["Dr. Jannika John, Sand 14", bachelor]);
    expect(sportFor("bed-sport-po2026")).toEqual(["PD Dr. Andreas Hoffmann, Wächterstraße 67", "+49 7071 29-76815"]);
  });

  it("shows the Praktikumsbüro of the B.Sc.'s Berufsfeldpraktikum only to B.Sc. Sportwissenschaft students", () => {
    const office = (id: Parameters<typeof campusDirectory>[0]) =>
      ids(campusDirectory(id).contacts).includes("sportwissenschaft-praktikumsbuero");
    expect(office("bsc-sportwissenschaft-gesundheitsfoerderung-po2026")).toBe(true);
    expect(office("bsc-sportwissenschaft-sportmanagement-po2018")).toBe(true);
    for (const id of ["bed-sport-po2015", "bed-sport-po2026", "med-sport-po2018"]) expect(office(id), id).toBe(false);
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

  it("gives each Geosciences student the advice, the Erasmus contact and the Fachschaft of their own subject", () => {
    const own = (id: string) =>
      ids(campusDirectory(id).contacts.filter((c) => c.department === "geowissenschaften")).map((contact) =>
        contact.replace("geowissenschaften-", ""),
      );
    for (const id of ["bsc-geooekologie-po2021", "msc-geooekologie-po2021"])
      expect(own(id).sort(), id).toEqual([
        "gecko-fachschaft",
        "geooekologie-auslandsbuero",
        "geooekologie-studienfachberatung",
        "pruefungsamt",
      ]);
    expect(own("bsc-umweltnaturwissenschaften-po2021").sort()).toEqual([
      "fachschaft",
      "pruefungsamt",
      "umweltnaturwissenschaften-auslandsbuero",
      "umweltnaturwissenschaften-studienfachberatung",
    ]);
    expect(own("msc-applied-environmental-geoscience-po2021").sort()).toEqual([
      "aeg-auslandsbuero",
      "aeg-fachschaft",
      "aeg-studienfachberatung",
      "pruefungsamt",
    ]);
    const geo = campusDirectory("msc-geowissenschaften-po2021");
    // The one coordinator who doesn't sit in the GUZ: the map must not lead there.
    expect(geo.contacts.find((c) => c.id === "geowissenschaften-geowissenschaften-auslandsbuero")).toMatchObject({
      address: { street: "Wilhelmstraße 56" },
    });
    expect(ids(geo.links)).toContain("geowissenschaften-msc-geowissenschaften-downloads");
    expect(ids(geo.links)).not.toContain("geowissenschaften-bsc-geowissenschaften-downloads");
  });

  it("names the Geographie's advisers only to the degree they advise", () => {
    const advisers = (id: string) =>
      campusDirectory(id)
        .contacts.find((c) => c.id === "geographie-studienfachberatung")
        ?.people?.map((p) => p.name.split(" ").at(-1));
    expect(advisers("ma-humangeographie-global-studies-po2021")).toEqual(["Halder"]);
    expect(advisers("msc-physische-geographie-po2021")).toEqual(["Braun"]);
    expect(advisers("nf-geographie-po2021")).toEqual(["Neidhardt"]);
    expect(advisers("bsc-geographie-po2021")).toEqual(["Neidhardt"]);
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
