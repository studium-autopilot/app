import { describe, expect, it } from "vitest";
import { publishedCalendar } from "../study/semester/calendar";
import { teachingDays } from "../study/semester/teachingDays";
import { fetchCentralData } from "./fetch";
import { CENTRAL_READER_VERSION, readCentralFile } from "./read";
import { parseChaptersFile } from "./schemas/chapters";
import { parseCoursesFile } from "./schemas/courses";
import { parseEventsFile } from "./schemas/events";
import { parseLiteratureFile } from "./schemas/literature";
import { CENTRAL_FILE_NAMES, type CentralFileName } from "./schemas/manifest";
import { parseOffersFile } from "./schemas/offers";
import { parseExamPeriods } from "./schemas/semester";
import { parseSourcesFile } from "./schemas/sources";
import { fakeNetwork, sha256Hex, SNAPSHOT, utf8Bytes } from "./testing";

/** A date for one weekday's tutorial groups (`fuer`), as published on 23.11.2026. */
const FOR_TUESDAY_GROUPS = {
  id: "2026-11-22-b110-bwl-abgabe-tutoriumsblatt-iii-tutorium-di",
  titel: "B110 BWL: Abgabe Tutoriumsblatt III (Tutorium Di)",
  datum: "2026-11-22",
  bis: "",
  uhrzeit: "",
  ort: "bis 12:00 · ILIAS-Kurs B110",
  kategorie: "Frist",
  status: "geschätzt",
  code: "B110",
  thema: "pflicht",
  fuer: { art: "Tutorium", tag: "Di" },
  quelle_url: "https://ovidius.uni-tuebingen.de/goto.php/crs/5701666",
  quelle_text: "",
  info: "Abgabe der Teamlösung zu Tutoriumsblatt III für einen Bonuspunkt, Frist der Dienstag-Tutorien.",
  geprueft: "",
};
const withEntry = (file: unknown, entry: object) => ({ ...(file as object), termine: [...(file as { termine: unknown[] }).termine, entry] });

/**
 * The published data of 10.11.2026 (`quellen.json` with the groups' websites of 20.11.2026), fetched and read through the real code
 * path: every check must pass, nothing may be dropped.
 */
describe("central data snapshot", async () => {
  const { deps, requests } = fakeNetwork(SNAPSHOT);
  const result = await fetchCentralData(deps, {});
  if (result.kind !== "ok") throw new Error(`fetch failed: ${JSON.stringify(result)}`);
  const json = (name: CentralFileName): unknown => {
    const outcome = result.files[name];
    if (outcome.status !== "updated") throw new Error(`${name}: ${outcome.status}`);
    return outcome.json;
  };
  const read = <K extends CentralFileName>(name: K) => {
    const file = readCentralFile(name, json(name), () => true);
    if (!file.ok) throw new Error(`${name}: ${file.reason}`);
    return file.data;
  };
  const published = CENTRAL_FILE_NAMES.filter((name) => result.files[name].status !== "absent");

  it("fetches the manifest with a minute cache-buster and each file pinned to its checksum", () => {
    expect(requests[0]).toBe(`https://studium-autopilot.github.io/ecoba-daten/v1/manifest.json?t=${Math.floor(deps.clock.now() / 60_000)}`);
    expect(requests).toContain("https://studium-autopilot.github.io/ecoba-daten/v1/termine.json?v=1ee5ee5f");
    expect(published).toEqual(CENTRAL_FILE_NAMES);
    expect(requests).toHaveLength(1 + published.length);
  });

  it("drops no entry", () => {
    const lists = [
      parseEventsFile(json("termine.json")),
      parseCoursesFile(json("veranstaltungen.json")),
      parseOffersFile(json("angebote.json")),
      parseChaptersFile(json("kapitel.json")),
      parseLiteratureFile(json("literatur.json")),
      parseSourcesFile(json("quellen.json")),
    ];
    const periods = parseExamPeriods(json("semester.json"));
    for (const parsed of [...lists, periods]) if (!parsed.ok) throw new Error(parsed.reason);
    expect(lists.map((parsed) => (parsed.ok ? parsed.list.entries.length : 0))).toEqual([174, 143, 48, 5, 5, 23]);
    expect([...lists, periods].flatMap((parsed) => (parsed.ok ? parsed.list.rejected : []))).toEqual([]);
  });

  it("reads every file", () => {
    const events = read("termine.json");
    expect(events).toHaveLength(174);
    // 113 entries hide a time in `ort` (none uses `uhrzeit`); every one is read, as a start or as the end of a window.
    const raw = (json("termine.json") as { termine: { ort?: string }[] }).termine;
    const withTime = events.filter((_, i) => /\d:\d\d/.test(raw[i]?.ort ?? ""));
    expect(withTime).toHaveLength(113);
    expect(withTime.filter((e) => (e.startMinute ?? e.endMinute ?? e.registration?.untilMinute) !== undefined)).toHaveLength(113);
    // The demo's invented word from the cohort's chat: one date, three sessions (`docs/demo.md`).
    expect(events.filter((e) => e.unofficial).map((e) => e.id)).toEqual(["central:2026-11-26-fragestunde-s100-mathe"]);
    expect(events.filter((e) => e.orientationCohort).map((e) => e.orientationCohort)).toEqual(["WS 2026/27"]);
    expect(events.filter((e) => e.interimTest)).toHaveLength(3);

    const timetable = read("veranstaltungen.json");
    expect(timetable.sessions.length).toBeGreaterThan(141);
    expect(new Set(timetable.sessions.map((s) => s.seriesId)).size).toBe(timetable.series.length);
    expect(timetable.sessions.filter((s) => s.unofficial).map((s) => [s.date, s.unofficial])).toEqual([
      ["2026-11-19", { room: "Hörsaal 21 (Kupferbau)" }],
      ["2026-11-24", { startMinute: 870 }],
      ["2026-11-25", { cancelled: true }],
      // B180's Tuesdays from 24.11. on, the Christmas break's official cancellations without it.
      ...["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22", "2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02"].map((date) => [date, { startMinute: 870 }]),
    ]);
    expect(read("kapitel.json").length).toBeGreaterThan(0);
    // Only the talks of angebote.json: all 28 are voluntary events of the Studium Generale.
    const talks = read("angebote.json");
    expect(talks).toHaveLength(28);
    expect(talks.every((t) => t.id.startsWith("central:angebote:vortrag-") && t.category === "event" && t.optional)).toBe(true);
    expect(new Set(talks.map((t) => t.groupId))).toEqual(new Set(["studium-generale"]));
    // Every group an event names is one students can follow.
    const sourceGroups = read("quellen.json");
    const groups = new Set(sourceGroups.map((g) => g.id));
    expect(groups.size).toBe(23);
    expect([...events, ...talks].filter((e) => e.groupId && !groups.has(e.groupId))).toEqual([]);
    // Every website the export names is on a host the app opens: a host missing from GROUP_LINK_DOMAINS fails here.
    const named = (json("quellen.json") as { gruppen: { webseiten?: unknown[] }[] }).gruppen.flatMap((g) => g.webseiten ?? []);
    expect(named).toHaveLength(35);
    expect(sourceGroups.flatMap((g) => g.websites ?? [])).toHaveLength(35);
    expect(sourceGroups.every((g) => g.websites?.length)).toBe(true);

    const periods = read("semester.json");
    expect(periods).toHaveLength(16);
    expect(periods[0]).toEqual({ semester: "WS 2026/27", sitting: "main", start: "2027-01-29", end: "2027-02-13", estimated: false });
    expect(periods[1]).toMatchObject({ sitting: "resit", estimated: true });
  });

  it("records what the reader makes of this snapshot under CENTRAL_READER_VERSION", async () => {
    const isTeachingDay = teachingDays(publishedCalendar());
    // The snapshot predates `fuer` (23.11.2026): one date as the export publishes it goes in, so the digest records `forGroups`.
    const input = (name: CentralFileName) => (name === "termine.json" ? withEntry(json(name), FOR_TUESDAY_GROUPS) : json(name));
    const output = published.map((name) => readCentralFile(name, input(name), isTeachingDay));
    const digest = await sha256Hex(utf8Bytes(JSON.stringify(output)));
    // Devices keep what an older reader stored until the version changes. Different output for the same files: bump
    // CENTRAL_READER_VERSION in read.ts and record the new digest here, so every device reads its files again.
    expect({ version: CENTRAL_READER_VERSION, digest }).toEqual({ version: 20, digest: "98300cac615176a6d669075a26b6ac86d3bbeb4054997bef18efacd152bf8a4f" });
  });

  it("rejects a file whose frame its reader doesn't know, so the last good state stays", () => {
    expect(readCentralFile("termine.json", { schema: 2, termine: [] }, () => true)).toEqual({ ok: false, reason: "schema-version" });
    expect(readCentralFile("kapitel.json", { schema: 2 }, () => true)).toEqual({ ok: false, reason: "schema-version" });
  });
});
