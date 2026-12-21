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

describe("central data snapshot", async () => {
  const { deps } = fakeNetwork(SNAPSHOT);
  const result = await fetchCentralData(deps, {});
  if (result.kind !== "ok") throw new Error(`fetch failed: ${JSON.stringify(result)}`);
  const json = (name: CentralFileName): unknown => {
    const outcome = result.files[name];
    if (outcome.status !== "updated") throw new Error(`${name}: ${outcome.status}`);
    return outcome.json;
  };
  const published = CENTRAL_FILE_NAMES.filter((name) => result.files[name].status !== "absent");

  it("parses every published file with zero dropped entries and valid cross-references", () => {
    const lists = [
      parseEventsFile(json("termine.json")),
      parseCoursesFile(json("veranstaltungen.json")),
      parseOffersFile(json("angebote.json")),
      parseChaptersFile(json("kapitel.json")),
      parseLiteratureFile(json("literatur.json")),
      parseSourcesFile(json("quellen.json")),
      parseExamPeriods(json("semester.json")),
    ];
    for (const parsed of lists) if (!parsed.ok) throw new Error(parsed.reason);
    expect(lists.flatMap((parsed) => (parsed.ok ? parsed.list.rejected : []))).toEqual([]);
    const events = readCentralFile("termine.json", json("termine.json"), () => true);
    const sources = readCentralFile("quellen.json", json("quellen.json"), () => true);
    if (!events.ok || !sources.ok) throw new Error("read failed");
    const groups = new Set(sources.data.map((g) => g.id));
    expect(events.data.filter((e) => e.groupId && !groups.has(e.groupId))).toEqual([]);
  });

  it("pins CENTRAL_READER_VERSION digest over the snapshot and rejects unknown schema frames", async () => {
    const isTeachingDay = teachingDays(publishedCalendar());
    const withForGroups = (file: unknown) => ({
      ...(file as object),
      termine: [...(file as { termine: unknown[] }).termine, FOR_TUESDAY_GROUPS],
    });
    const output = published.map((name) =>
      readCentralFile(name, name === "termine.json" ? withForGroups(json(name)) : json(name), isTeachingDay),
    );
    const digest = await sha256Hex(utf8Bytes(JSON.stringify(output)));
    expect({ version: CENTRAL_READER_VERSION, digest }).toEqual({
      version: 21,
      digest: "6692b80164275f6706391c64766f726c9df3c16605c93672b02e631f25a06117",
    });
    expect(readCentralFile("termine.json", { schema: 2, termine: [] }, () => true)).toEqual({
      ok: false,
      reason: "schema-version",
    });
  });
});
