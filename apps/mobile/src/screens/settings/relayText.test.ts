import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { DAYS, OPEN } from "@studium-autopilot/relay/server";
import { describe, expect, it } from "vitest";
import { SEEN_KIND } from "../../data/documentRepo";
import type { RelayStatus } from "../../state/relay";
import { ADD_DEVICE_DETAIL, connectedText, joinedLine, memberMeta, NEVER_WORDS, RELAY_CONFIRM, RELAY_CONSENT_PARTS, RELAY_FAILURE_TEXT, relayConsentParts, relayDetail, relayLabel, SYNCED_KIND_WORDS } from "./relayText";

const status = (patch: Partial<RelayStatus>): RelayStatus => ({
  supported: true, on: true, running: false, lastSyncAt: null, problem: null, devices: 2, open: false, canCreate: true, ...patch,
});
// 24.11.2026, 14:05 in Berlin.
const AT = Date.UTC(2026, 10, 24, 13, 5);
const TODAY = "2026-11-24";
const part = (label: string) => RELAY_CONSENT_PARTS.find((one) => one.label === label)?.text ?? "";
const SRC = join(__dirname, "../..");
// When the server deletes a space with one device (`janitor.ts`): class `open` after `OPEN.loneMs`, every other after `DAYS.lone`.
const OPEN_END = `${OPEN.loneMs / 3_600_000} Stunden`;
const LONE_END = `${DAYS.lone} Tagen`;

/** Every source file of the app outside tests and test helpers. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "testing" ? [] : sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("the relay's consent", () => {
  it("names every kind of the student's data that a sync file carries, in its first part", () => {
    // The kinds as the code declares them (`RowKind`), the acknowledgments and the learning log: exactly the words' keys.
    const declared = [...readFileSync(join(SRC, "data/userRows.ts"), "utf8").matchAll(/^\s*\|\s*"(\w+)"/gm)].map((match) => match[1]);
    expect(declared.length).toBeGreaterThan(10);
    expect(Object.keys(SYNCED_KIND_WORDS).sort()).toEqual([...declared, SEEN_KIND, "learningEvent"].sort());
    for (const [kind, words] of Object.entries(SYNCED_KIND_WORDS)) expect(part("Was geht"), kind).toContain(words);
  });

  it("names no kind the app writes that the words leave out: every literal kind a row is written under is in them", () => {
    const written = new Set<string>();
    for (const path of sources(SRC)) {
      const text = readFileSync(path, "utf8");
      for (const match of text.matchAll(/\b(?:putRow|deleteRow|liveRows)\(\s*\w+\s*,\s*"(\w+)"/g)) written.add(match[1] as string);
    }
    expect(written.size).toBeGreaterThan(5);
    for (const kind of written) expect(Object.keys(SYNCED_KIND_WORDS), kind).toContain(kind);
  });

  it("names everything that never goes, in its own part", () => {
    for (const words of NEVER_WORDS) expect(part("Was nie geht")).toContain(words);
    expect(part("Was geht")).not.toMatch(/Uni-Login|Mail|Kalender-Link|KI-Assistent/);
  });

  it("says that a device's ratings come only from connected devices, and what a fresh start loses", () => {
    expect(part("Jedes Gerät zählt")).toContain("Deine Lernhistorie kommt nur von Geräten an, die verbunden sind oder waren");
    expect(part("Jedes Gerät zählt")).toContain("fehlt späteren Geräten die Lernhistorie von Geräten, die du nicht wieder verbindest");
    expect(RELAY_CONFIRM.reconnect.text).toContain("Späteren Geräten fehlt die Lernhistorie");
  });

  it("says what the server and Cloudflare see, that a removed device keeps the key, and how it ends", () => {
    expect(part("Wer es lesen kann")).toContain("Cloudflare speichert wie bei jedem Abruf deine IP-Adresse und die Uhrzeit, mindestens 31 Tage.");
    expect(part("Wer es lesen kann")).toContain("Ein Gerät, das du entfernst, behält den Schlüssel");
    expect(part("Wohin")).toContain("mcp.studium-autopilot.de");
    expect(part("Beenden")).toMatch(/90 Tagen.*nicht wiederherstellbar/s);
    expect(RELAY_CONSENT_PARTS.map((one) => one.label)).toEqual(["Was geht", "Wohin", "Wer es lesen kann", "Was nie geht", "Jedes Gerät zählt", "Beenden"]);
  });
});

describe("a space with one device: its end as the server keeps it", () => {
  it("the consent, before any device knows the space's class, names the end of every class, on a device that sets up or joins", () => {
    // An iPhone or an Android falls back to `open` where its attestation fails, a PC has only `open`, and a PC that shows the
    // consent of a device that joins can set a space up too.
    for (const device of ["sets-up", "joins"] as const) {
      const ending = relayConsentParts(device).find((one) => one.label === "Beenden")?.text;
      expect(ending, device).toContain(`mit nur einem Gerät schon nach ${OPEN_END} oder ${LONE_END}.`);
    }
  });

  it("the row says its own class's end: 24 hours for `open`, 7 days for an attested space, both while the listing hasn't said", () => {
    const alone = (open: boolean | null, device: "iPhone" | "Android" | "PC") => relayDetail(status({ devices: 1, open, lastSyncAt: AT }), false, device, TODAY);
    // An iPhone's App Attest space, as before.
    expect(alone(false, "iPhone")).toEqual({ text: `Noch kein zweites Gerät. Ohne eins endet der Abgleich nach ${LONE_END}.`, warn: false, end: null });
    // Every device kind can be in either class: an Android or a PC through `open`, or joined to an attested space.
    for (const device of ["iPhone", "Android", "PC"] as const) {
      expect(alone(true, device).text, device).toBe(`Noch kein zweites Gerät. Ohne eins endet der Abgleich nach ${OPEN_END}.`);
      expect(alone(false, device).text, device).toBe(`Noch kein zweites Gerät. Ohne eins endet der Abgleich nach ${LONE_END}.`);
      expect(alone(null, device).text, device).toBe(`Noch kein zweites Gerät. Ohne eins endet der Abgleich nach ${OPEN_END} oder ${LONE_END}.`);
    }
  });
});

describe("the relay's row", () => {
  it("says when it last ran and how many devices there are", () => {
    expect(relayDetail(status({ lastSyncAt: AT }), false, "iPhone", TODAY)).toEqual({ text: "Über unseren Server · zuletzt 14:05 · 2 Geräte", warn: false, end: null });
    expect(relayDetail(status({ running: true, devices: null }), false, "iPhone", TODAY).text).toBe("Gleicht über unseren Server ab …");
  });

  it("tells writes paused (still receives) from paused, and every other problem in its own words", () => {
    const text = (problem: RelayStatus["problem"], devices = 2) => relayDetail(status({ problem, devices, lastSyncAt: AT }), false, "iPad", TODAY);
    expect(text("writes-paused")).toEqual({ text: "Unser Server ist für heute ausgelastet, deine Änderungen warten bis morgen.", warn: true, end: null });
    expect(text("paused")).toEqual({ text: "Unser Server ist für heute ausgelastet.", warn: true, end: null });
    expect(text("offline").text).toBe("Offline, deine Änderungen warten auf diesem iPad.");
    expect(relayDetail(status({ problem: "offline" }), false, "Android", TODAY).text).toBe("Offline, deine Änderungen warten auf diesem Gerät.");
    expect(text("full").text).toBe("Speicher auf dem Server voll.");
    expect(text("full", 1)).toEqual({ text: "Wartet auf dein zweites Gerät", warn: false, end: null });
    expect(text("removed")).toEqual({ text: "Dieses Gerät wurde entfernt. Neu verbinden?", warn: true, end: "removed" });
    expect(text("removed", 1)).toEqual({ text: "Der Abgleich wurde beendet, weil kein zweites Gerät dazukam. Deine Daten sind auf diesem Gerät.", warn: true, end: "expired" });
    expect(text("no-key")).toEqual({ text: "Schlüssel fehlt (Gerät wiederhergestellt). Neu verbinden?", warn: true, end: "no-key" });
  });

  it("off and in demo mode, says what it is, never a problem", () => {
    expect(relayDetail(status({ on: false, problem: "removed" }), false, "iPhone", TODAY)).toEqual({ text: "Mit deinem PC und deinen anderen Geräten, Ende-zu-Ende verschlüsselt", warn: false, end: null });
    expect(relayDetail(status({ problem: "paused" }), true, "iPhone", TODAY)).toEqual({ text: "Nicht im Demo-Modus", warn: false, end: null });
  });

  it("names devices by their type, and each side of a join the other", () => {
    expect([relayLabel("iPhone"), relayLabel("iPad"), relayLabel("PC"), relayLabel("Android")]).toEqual(["iPhone", "iPad", "Windows-PC", "Android"]);
    expect(ADD_DEVICE_DETAIL.Android).toBe("Für dein iPhone, dein iPad, deinen PC oder ein weiteres Android-Gerät");
    // "Code anzeigen" names the devices the code is for, never the one it is shown on as if it were another.
    expect(ADD_DEVICE_DETAIL.PC).toBe("Für dein iPhone, dein iPad oder einen weiteren PC");
    expect(ADD_DEVICE_DETAIL.iPad).toBe("Für dein iPhone, deinen PC oder ein weiteres iPad");
    expect(ADD_DEVICE_DETAIL.iPhone).toBe("Für dein iPad, deinen PC oder ein weiteres iPhone");
    // A PC has no "Alle Geräte trennen und neu verbinden": removing a device there says where that button is.
    expect(RELAY_CONFIRM.remove("iPhone", "PC").text).toMatch(/„Alle Geräte trennen und neu verbinden“ auf deinem iPhone oder iPad\.$/);
    expect(RELAY_CONFIRM.remove("Windows-PC", "iPhone").text).toMatch(/„Alle Geräte trennen und neu verbinden“\.$/);
    expect(joinedLine([])).toEqual({ text: "Wartet auf dein anderes Gerät", joined: false });
    expect(joinedLine(["iPad"])).toEqual({ text: "Neues Gerät: iPad", joined: true });
    expect([connectedText("iPhone"), connectedText(null)]).toEqual(["Verbunden mit: iPhone", "Verbunden"]);
    expect([memberMeta({ self: true, seen: TODAY }, TODAY), memberMeta({ self: false, seen: TODAY }, TODAY), memberMeta({ self: false, seen: "2026-11-20" }, TODAY)]).toEqual([
      "Dieses Gerät",
      "Heute gesehen",
      "Zuletzt Fr 20.11.",
    ]);
  });
});

describe("the relay's failures", () => {
  it("give every reason a sentence of its own, and only App Attest's names Apple, an iPhone or an iPad", () => {
    const reasons = Object.keys(RELAY_FAILURE_TEXT) as (keyof typeof RELAY_FAILURE_TEXT)[];
    expect(new Set(Object.values(RELAY_FAILURE_TEXT)).size).toBe(reasons.length);
    for (const reason of reasons) expect(/Apple|iPhone|iPad/.test(RELAY_FAILURE_TEXT[reason]), reason).toBe(reason === "attest");
    for (const reason of reasons) expect(RELAY_FAILURE_TEXT[reason], reason).toMatch(/\.$/);
  });

  it("promise no day for the open pool, whose 200 standing spaces can stay full for days, and offer a code or later", () => {
    const sentence = RELAY_FAILURE_TEXT["open-full"];
    expect(sentence).toBe(
      "Auf unserem Server ist gerade kein Platz für einen neuen Abgleich. Verbinde dieses Gerät mit einem Code von deinem anderen Gerät oder versuch es später noch einmal.",
    );
    expect(sentence).not.toMatch(/heute|morgen|Tag/i);
  });
});
