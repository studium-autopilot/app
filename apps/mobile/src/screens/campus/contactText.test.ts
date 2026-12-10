import { campusDirectory, type Contact, type OfficeHours } from "@studium-autopilot/core";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { addressLine, caption, contactActions, contactLines, hoursDetail, hoursLabel, keepNumbers, mapsHint, mapsUrl, openAddress, showsAudiences, slotLines, telUrl, todayLabel } from "./contactText";

const contact = (programme: string, id: string) => campusDirectory(programme).contacts.find((c) => c.id === id)!;
/** The text as read: no-break spaces and word joiners keep a line together on screen. */
const plain = (text: string) => text.replace(/\u00a0/g, " ").replace(/\u2060/g, "");
const SOURCE = { url: "https://uni-tuebingen.de/", checked: "2026-11-12" };
const MONDAY = (minute: number) => ({ date: "2026-11-09", minute });
const THURSDAY = (minute: number) => ({ date: "2026-11-12", minute });

describe("a contact's hours", () => {
  it("writes days with the same hours on one line, unbreakable", () => {
    const [bachelor] = contact("ecoba-po2023", "studienfachberatung").hours;
    expect(slotLines(bachelor!, THURSDAY(7 * 60)).map((line) => plain(line.text))).toEqual(["Di, Mi 10:00–12:00", "Do 08:40–11:20"]);
    expect(slotLines(bachelor!, THURSDAY(7 * 60))[0]!.text).not.toMatch(/ /);
  });

  it("marks today's line before and while it is open, and not once it is over", () => {
    const [bachelor] = contact("ecoba-po2023", "studienfachberatung").hours;
    const today = (minute: number) => slotLines(bachelor!, THURSDAY(minute)).map((line) => line.state);
    expect(today(7 * 60)).toEqual([null, "today"]);
    expect(today(9 * 60)).toEqual([null, "now"]);
    expect(today(11 * 60 + 20)).toEqual([null, null]);
  });

  it("names the degree only where the card shows hours for several", () => {
    const office = contact("med-wirtschaftswissenschaft-po2018", "studierendensekretariat");
    expect(showsAudiences(office.hours)).toBe(true);
    expect(office.hours.map((h) => hoursLabel(h, true))).toEqual(["Bachelor", "Master", "Telefonisch"]);
    const advice = contact("ecoba-po2023", "studienfachberatung");
    expect(advice.hours.map((h) => hoursLabel(h, showsAudiences(advice.hours)))).toEqual(["Mit Termin"]);
  });

  it("says where, that it is also online, and that the counter gives no advice", () => {
    expect(plain(hoursDetail(contact("msc-economics-po2023", "studienfachberatung").hours[0]!))).toBe("Raum 307 · oder online");
    expect(plain(hoursDetail(contact("ecoba-po2023", "pruefungsamt").hours[0]!))).toBe("Raum 0.01 · Abgabe und Abholung, keine Beratung");
    // Who holds the hours, each day with its name on one line.
    const bachelor = hoursDetail(contact("ecoba-po2023", "studienfachberatung").hours[0]!);
    expect(plain(bachelor)).toBe("Raum 027, donnerstags 026 · Di Hann, Mi Stoppel, Do Goletz");
    expect(bachelor).toContain("Mi\u00a0Stoppel");
  });

  it("writes a meeting by its start and mail hours without times", () => {
    // A meeting without an end stays "heute" all evening: nobody says when it is over.
    const [meeting] = slotLines(contact("ecoba-po2023", "fachschaft").hours[0]!, MONDAY(21 * 60));
    expect({ ...meeting, text: plain(meeting!.text) }).toEqual({ text: "Mo ab 20:15", state: "today" });
    const mail: OfficeHours = { kind: "mail", slots: [] };
    expect(slotLines(mail, MONDAY(600))).toEqual([{ text: "nach Anmeldung per E-Mail", state: null }]);
  });
});

describe("an office's folded row", () => {
  it("says when it is open today: now, later, by phone, or nothing once it is over", () => {
    const advice = contact("ecoba-po2023", "studienfachberatung");
    expect(todayLabel(advice, THURSDAY(8 * 60))).toBe("heute ab 08:40");
    expect(todayLabel(advice, THURSDAY(9 * 60))).toBe("jetzt bis 11:20");
    expect(todayLabel(advice, THURSDAY(12 * 60))).toBeNull();
    const office = contact("ecoba-po2023", "studierendensekretariat");
    expect(todayLabel(office, THURSDAY(7 * 60))).toBe("heute telefonisch ab 08:30");
    expect(todayLabel(contact("ecoba-po2023", "fachschaft"), MONDAY(19 * 60))).toBe("heute ab 20:15");
  });
});

describe("a card's estimated height", () => {
  it("counts what the iPad's cards measured: a base, a line per hour, a person, a second row of buttons", () => {
    const office: Contact = { id: "x", name: "Büro", about: "", address: { street: "Weg 1", postcode: "72074", city: "Tübingen" }, hours: [], web: "https://uni-tuebingen.de/", source: SOURCE };
    expect(contactLines(office)).toBe(8.5);
    const busy: Contact = {
      ...office,
      hours: [{ kind: "appointment", slots: [{ weekday: 2, start: 600, end: 720 }], booking: "https://www.supersaas.de/x" }],
      people: [{ name: "Eine Person" }],
      email: "x@uni-tuebingen.de",
      phone: "+49 7071 29-0",
    };
    // One line of hours, one person, and four buttons, which take a second row.
    expect(contactLines(busy)).toBeCloseTo(8.5 + 1 + 2.3 + 2);
  });
});

describe("captions", () => {
  it("keep a number with its word, an address and a floor too", () => {
    expect(keepNumbers("Beratung · Wilhelmstraße 19, Raum 3.25")).toBe("Beratung · Wilhelmstraße\u00a019, Raum\u00a03.25");
    // After a comma the line may break: "36," and "1. OG" are two parts.
    expect(keepNumbers("Mohlstraße 36, 1. OG")).toBe("Mohlstraße\u00a036, 1.\u00a0OG");
    expect(keepNumbers("Studienplan und Fragen")).toBe("Studienplan und Fragen");
  });

  it("set long words with German soft hyphens, so iOS doesn't break them by its own rules", () => {
    expect(caption("Nachteilsausgleich")).toBe("Nach\u00adteils\u00adaus\u00adgleich");
    expect(plain(caption("Wilhelmstraße 19")).replace(/\u00ad/g, "")).toBe("Wilhelmstraße 19");
    expect(caption("Wilhelmstraße 19")).toContain("\u00a019");
  });
});

describe("a contact's actions", () => {
  it("books where the student's hours book, and writes to the student's mailbox", () => {
    expect(contactActions(contact("ecoba-po2023", "studienfachberatung"))).toEqual({
      booking: "https://www.supersaas.de/schedule/StudienfachberatungWiwi/Terminevergabe_Beratung_Wiwi",
      email: "studienfachberatung@wiwi.uni-tuebingen.de",
      phone: "+49 7071 29-76415",
    });
    expect(contactActions(contact("bed-wiwi-po2015", "studienfachberatung"))).toMatchObject({ booking: null, email: "widi@wiwi.uni-tuebingen.de" });
  });

  it("links to Apple Maps and to the phone", () => {
    const { address } = contact("ecoba-po2023", "auslandsbuero");
    expect(plain(addressLine(address, "Büro 113"))).toBe("Nauklerstraße 47, Büro 113");
    expect(mapsUrl(address)).toBe("https://maps.apple.com/?address=Nauklerstra%C3%9Fe%2047%2C%2072074%20T%C3%BCbingen");
    expect(telUrl("+49 7071 29-76415")).toBe("tel:+4970712976415");
  });

  it("opens the address in Android's map app, else Google Maps in the browser, never Apple's, and names no Apple app (A11)", async () => {
    const { address } = contact("ecoba-po2023", "auslandsbuero");
    const query = "Nauklerstra%C3%9Fe%2047%2C%2072074%20T%C3%BCbingen";
    expect(mapsUrl(address, "android")).toBe(`https://www.google.com/maps/search/?api=1&query=${query}`);
    expect(mapsHint("android")).toBe("Öffnet die Adresse in Karten");
    const opened: string[] = [];
    await openAddress(address, "android", async (url) => void opened.push(url));
    expect(opened).toEqual([`geo:0,0?q=${query}`]);
    // A phone without a map app: React Native's openURL rejects the geo: link.
    opened.length = 0;
    await openAddress(address, "android", async (url) => {
      opened.push(url);
      if (url.startsWith("geo:")) throw new Error("No Activity found to handle Intent");
    });
    expect(opened).toEqual([`geo:0,0?q=${query}`, mapsUrl(address, "android")]);
  });

  it("keeps iOS's and the web's Apple Maps and its words", async () => {
    const { address } = contact("ecoba-po2023", "auslandsbuero");
    for (const os of ["ios", "web"]) {
      const opened: string[] = [];
      await openAddress(address, os, async (url) => void opened.push(url));
      expect(opened).toEqual([mapsUrl(address)]);
      expect(mapsUrl(address, os)).toBe(mapsUrl(address));
      expect(mapsHint(os)).toBe("Öffnet Apple Karten");
    }
  });

  it("lets the card's address take its target and its hint from the platform", () => {
    const card = readFileSync(new URL("./ContactCard.tsx", import.meta.url), "utf8");
    expect(card).toContain("openAddress(contact.address, Platform.OS,");
    expect(card).toContain("accessibilityHint={mapsHint(Platform.OS)}");
    expect(card).not.toContain("Apple Karten");
  });

  it("opens no address in Apple Maps on Android: no screen hands mapsUrl straight to Linking.openURL", () => {
    const screens = fileURLToPath(new URL("..", import.meta.url));
    // Windows lists the files with backslashes.
    const sources = readdirSync(screens, { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
    const direct = sources.filter((file) => /openURL\(\s*mapsUrl\(/.test(readFileSync(`${screens}/${file}`, "utf8")));
    expect(sources).toContain("campus/MensaScreen.tsx");
    expect(direct).toEqual([]);
  });
});
