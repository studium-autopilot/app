import { describe, expect, it } from "vitest";
// Core's test helper by path: test-only, so neither package's public API carries it.
import { threadCpu } from "../../../core/src/testing/threadCpu";
import { parseIliasDate, parseIliasPeriod, parseIliasSize, parseSessionTitle } from "./values";

const TODAY = "2026-10-16";
const at = (date: string, minute: number | null) => ({ date, minute });

describe("parseIliasDate", () => {
  it("reads German and English formats, resolved against the Berlin date", () => {
    const cases: [string, ReturnType<typeof at> | null][] = [
      ["12. Okt 2026, 10:15", at("2026-10-12", 615)],
      ["1. Mär 2026, 08:00", at("2026-03-01", 480)],
      ["3. Mai 2027", at("2027-05-03", null)],
      ["20. Apr. 2026, 9:05", at("2026-04-20", 545)],
      ["5. Oktober 2026, 14:00", at("2026-10-05", 840)],
      ["12. Oct 2026, 10:15", at("2026-10-12", 615)],
      ["24. Dec 2026", at("2026-12-24", null)],
      ["12.10.2026, 10:15", at("2026-10-12", 615)],
      ["Heute, 10:15", at("2026-10-16", 615)],
      ["Gestern, 18:02", at("2026-10-15", 1082)],
      ["Morgen, 12:00", at("2026-10-17", 720)],
      ["Yesterday, 08:00", at("2026-10-15", 480)],
      ["Geändert am 2. Nov 2026, 13:45 Uhr", at("2026-11-02", 825)],
      ["31. Feb 2026", null],
      ["Anzahl Seiten: 15", null],
      ["Version: 2", null],
      ["", null],
    ];
    for (const [text, expected] of cases) expect(parseIliasDate(text, TODAY), text).toEqual(expected);
    expect(parseIliasDate("Gestern, 23:00", "2027-01-01")).toEqual(at("2026-12-31", 1380));
    expect(parseIliasDate("12. Okt 2026, 25:00", TODAY)).toEqual(at("2026-10-12", null));
  });
});

describe("parseIliasSize", () => {
  it("reads ILIAS sizes (decimal point, steps of 1000) and variants", () => {
    const cases: [string, number | null][] = [["1.11 MB", 1_110_000], ["116.63 KB", 116_630], ["345 Bytes", 345], ["4.3 MB", 4_300_000],
      ["1,5 GB", 1_500_000_000], ["12.345 Bytes", 12_345], ["1,234.5 KB", 1_234_500], ["1.234,5 KB", 1_234_500], ["pdf", null], ["", null]];
    for (const [text, expected] of cases) expect(parseIliasSize(text), text).toBe(expected);
  });

  it("stays fast on long digit runs", () => {
    const { result, ms } = threadCpu(() => [parseIliasSize("1".repeat(200_000)), parseIliasSize(`${"1,".repeat(100_000)} MB`), parseIliasDate("1.".repeat(100_000), TODAY)]);
    expect(result).toEqual([null, null, null]);
    expect(ms).toBeLessThan(1000);
  });
});

describe("parseSessionTitle", () => {
  it("splits date, times and title, and gives a stable dated title", () => {
    expect(parseSessionTitle("12. Okt 2026, 10:15 - 11:45: Vorlesung 1", TODAY)).toEqual({
      date: "2026-10-12", startMinute: 615, endDate: null, endMinute: 705, title: "Vorlesung 1",
      stableTitle: "2026-10-12, 10:15 - 11:45: Vorlesung 1",
    });
    expect(parseSessionTitle("12. Okt 2026: Exkursion", TODAY)?.stableTitle).toBe("2026-10-12: Exkursion");
    expect(parseSessionTitle("Heute, 14:15 - 15:45: Übung 1", TODAY)?.stableTitle).toBe("2026-10-16, 14:15 - 15:45: Übung 1");
    expect(parseSessionTitle("12. Okt 2026, 10:15 - 11:45", TODAY)?.stableTitle).toBe("2026-10-12, 10:15 - 11:45");
    const block = parseSessionTitle("12. Okt 2026, 10:00 - 13. Okt 2026, 12:00: Blockseminar", TODAY);
    expect([block?.endDate, block?.endMinute, block?.title]).toEqual(["2026-10-13", 720, "Blockseminar"]);
    expect(parseSessionTitle("Vorlesung ohne Datum", TODAY)).toBeNull();
  });

  it("reads its own stable title back, without a today", () => {
    for (const raw of ["12. Okt 2026, 10:15 - 11:45: Sitzung 1: Vektoren", "12. Okt 2026: Exkursion", "12. Okt 2026, 10:00 - 13. Okt 2026, 12:00: Block"]) {
      const first = parseSessionTitle(raw, TODAY);
      expect(first && parseSessionTitle(first.stableTitle, null)).toEqual(first);
    }
    expect(parseSessionTitle("Heute, 14:15 - 15:45: Übung 1", null)).toBeNull();
    // An end day ILIAS writes as "Morgen" is a date in the stable title: tomorrow the same session reads "Heute".
    const overnight = parseSessionTitle("Heute, 22:00 - Morgen, 02:00: Nachtwanderung", TODAY);
    expect(overnight?.stableTitle).toBe("2026-10-16, 22:00 - 2026-10-17, 02:00: Nachtwanderung");
    expect(overnight && parseSessionTitle(overnight.stableTitle, null)).toEqual(overnight);
    expect(parseSessionTitle("2026-02-30, 10:15 - 11:45: Übung 1", null)).toBeNull();
  });
});

describe("parseIliasPeriod", () => {
  it("reads a course's Veranstaltungszeitraum as measured, and nothing else", () => {
    expect(parseIliasPeriod("12. Okt 2026 - 5. Feb 2027")).toEqual({ start: "2026-10-12", end: "2027-02-05" });
    expect(parseIliasPeriod("12. Okt 2026 – 30. Apr 2027")).toEqual({ start: "2026-10-12", end: "2027-04-30" });
    for (const text of ["", "12. Okt 2026", "Heute - Morgen", "5. Feb 2027 - 12. Okt 2026", "12. Okt 2026 - 5. Feb 2027 - 1. Mär 2027"]) {
      expect(parseIliasPeriod(text), text).toBeNull();
    }
  });
});
