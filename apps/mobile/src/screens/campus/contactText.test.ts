import { campusDirectory, type Contact } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { contactLines, personActions, todayLabel } from "./contactText";

describe("todayLabel", () => {
  it("does not report chemie-fachschaft's fortnightly meeting as 'heute ab 18:15' on a Wednesday", () => {
    const chemie = campusDirectory("bsc-chemie-po2025").contacts.find((c) => c.id === "chemie-fachschaft");
    expect(chemie).toBeDefined();
    // 2026-12-23 is a Wednesday (ISO weekday 3), 10:00 Berlin time.
    expect(todayLabel(chemie!, { date: "2026-12-23", minute: 10 * 60 })).toBeNull();
  });
});

describe("personActions", () => {
  it("exposes a callable tel: action for phone-only Prüfungsamt staff such as Germanistik Bachelor", () => {
    const pruefungsamt = campusDirectory("hf-germanistik-po2022").contacts.find(
      (c) => c.id === "germanistik-pruefungsamt",
    );
    expect(pruefungsamt).toBeDefined();
    expect(pruefungsamt?.people?.length).toBeGreaterThanOrEqual(1);

    const sauer = pruefungsamt!.people![0]!;
    const actions = personActions(sauer);
    expect(actions.meta).toBe("B.A. & M.A. Germanistik · Raum\u00a01.23");
    expect(actions.email).toBeNull();
    expect(actions.phone).toEqual({
      display: "+49\u00a07071\u00a029-74343",
      url: "tel:+4970712974343",
      label: "Dr. Eckhard Sauer anrufen, +49 7071 29-74343",
    });
  });

  it("exposes both mailto: and tel: actions when a person has email and phone", () => {
    const actions = personActions({
      name: "Dr. Beispiel",
      role: "Studienberatung",
      room: "Raum 2.10",
      email: "beispiel@uni-tuebingen.de",
      phone: "+49 7071 29-12345",
    });
    expect(actions.meta).toBe("Studienberatung · Raum\u00a02.10");
    expect(actions.email).toEqual({
      url: "mailto:beispiel@uni-tuebingen.de",
      label: "E-Mail an Dr. Beispiel",
    });
    expect(actions.phone).toEqual({
      display: "+49\u00a07071\u00a029-12345",
      url: "tel:+4970712912345",
      label: "Dr. Beispiel anrufen, +49 7071 29-12345",
    });
  });

  it("returns null actions when a person has neither email nor phone", () => {
    const actions = personActions({ name: "Prof. Muster", role: "Lehramt" });
    expect(actions.meta).toBe("Lehramt");
    expect(actions.email).toBeNull();
    expect(actions.phone).toBeNull();
  });
});

describe("contactLines", () => {
  it("adds card height estimate when a person has a phone line", () => {
    const base: Contact = {
      id: "test-office",
      name: "Prüfungsamt",
      about: "Prüfungen",
      address: { street: "Wilhelmstraße 19", postcode: "72074", city: "Tübingen" },
      hours: [],
      people: [{ name: "Dr. Beispiel", role: "Bachelor" }],
      web: "https://uni-tuebingen.de/",
      source: { url: "https://uni-tuebingen.de/", checked: "2026-12-22" },
    };
    const withPhone: Contact = {
      ...base,
      people: [{ name: "Dr. Beispiel", role: "Bachelor", phone: "+49 7071 29-12345" }],
    };
    expect(contactLines(withPhone)).toBeGreaterThan(contactLines(base));
  });
});
