import { berlinToUtc } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import {
  assessment, averageGrade, breakJoints, cardKinds, cardsForToday, dateRange, keepParts, keepRoom, dateWithDistance, distance, ects, euro, fileSize, freeGrade, grade, hoursRange, inInterval, instant, interval, longDay, minutes, monthShort,
  pageRanges, pastDate, percent, shortDate, time, timeRange, weekdayList, weeklyHours, wholeWords,
} from "./format";
import { typeset } from "./typeset";

const TODAY = "2026-11-09";

describe("format", () => {
  it("writes the weekdays of office hours as ranges or lists", () => {
    expect(weekdayList([1, 2, 3, 4, 5])).toBe("Mo–Fr");
    expect(weekdayList([4, 1, 2, 3])).toBe("Mo–Do");
    expect(weekdayList([2, 5])).toBe("Di, Fr");
    expect(weekdayList([2, 3])).toBe("Di, Mi");
    expect(weekdayList([1, 2, 3, 6, 7])).toBe("Mo–Mi, Sa, So");
  });

  it("writes opening hours up to midnight, and a start without an end", () => {
    expect(hoursRange(480, 1440)).toBe("08:00–24:00");
    expect(hoursRange(1215)).toBe("ab 20:15");
  });

  it("keeps a line of weekly hours together: no break at a space or a dash", () => {
    expect(weeklyHours([1, 2, 3, 4, 5], 480, 1440)).toBe("Mo\u2060–\u2060Fr\u00a008:00\u2060–\u206024:00");
    expect(weeklyHours([2, 3], 600)).toBe("Di,\u00a0Mi\u00a0ab\u00a010:00");
  });

  it("writes a price in euros", () => {
    expect([370, 85, 1200].map(euro)).toEqual(["3,70 €", "0,85 €", "12,00 €"]);
  });

  it("shortens a month to three letters for an axis", () => {
    expect([1, 3, 12].map(monthShort)).toEqual(["Jan", "Mär", "Dez"]);
  });

  it("writes row dates without the year inside the study year", () => {
    expect(shortDate("2026-10-19", TODAY)).toBe("Mo 19.10.");
    expect(shortDate("2027-09-30", TODAY)).toBe("Do 30.09.");
    expect(shortDate("2028-02-06", TODAY)).toBe("06.02.2028");
    expect(shortDate("2026-09-30", TODAY)).toBe("30.09.2026");
    // A day that is over keeps the short form for the half year before today (a course's first files).
    expect(pastDate("2026-09-15", TODAY)).toBe("Di 15.09.");
    expect(pastDate("2026-10-19", TODAY)).toBe("Mo 19.10.");
    expect(pastDate("2025-09-15", TODAY)).toBe("15.09.2025");
    expect(pastDate("2028-02-06", TODAY)).toBe("06.02.2028");
  });

  it("says the distance in words", () => {
    expect(distance(TODAY, TODAY)).toBe("heute");
    expect(distance("2026-11-10", TODAY)).toBe("morgen");
    expect(distance("2026-11-08", TODAY)).toBe("gestern");
    expect(distance("2026-11-14", TODAY)).toBe("in 5 Tagen");
    expect(distance("2026-11-06", TODAY)).toBe("vor 3 Tagen");
    expect(dateWithDistance("2026-11-14", TODAY)).toBe("Sa 14.11. · in 5 Tagen");
  });

  it("writes ranges as design.md shows them", () => {
    expect(dateRange("2026-10-19", "2026-10-25", TODAY)).toBe("19.–25.10.");
    expect(dateRange("2026-10-12", "2027-02-06", TODAY)).toBe("12.10. – 06.02.");
    expect(dateRange("2027-10-12", "2027-10-14", TODAY)).toBe("12.10.2027 – 14.10.2027");
    expect(timeRange(600, 720)).toBe("10:00–12:00");
    expect(timeRange(600, undefined)).toBe("10:00");
    expect(timeRange(undefined, 1435)).toBe("bis 23:55");
    expect(time(1440)).toBe("23:59");
  });

  it("names the day for the large title", () => {
    expect(longDay(TODAY)).toBe("Montag, 9. November");
  });

  it("writes numbers the German way", () => {
    expect(grade(2.3)).toBe("2,3");
    expect(grade(2, 1)).toBe("2,0");
    expect(grade(1.85, 2)).toBe("1,85");
    // Averages are cut, never rounded (BRPO 2021 § 19 Abs. 3 Satz 3).
    expect(averageGrade(53 / 30)).toBe("1,76");
    expect(averageGrade(1.999)).toBe("1,99");
    expect(averageGrade(1.58)).toBe("1,58");
    expect(averageGrade(1.76, 1)).toBe("1,7");
    expect(averageGrade(2)).toBe("2,00");
    // The Zielnote 1,85 read "1,9" on Studium and "1,85" on Heute (bug B2).
    expect([freeGrade(1.85), freeGrade(2), freeGrade(2.4), freeGrade(1.1)]).toEqual(["1,85", "2,0", "2,4", "1,1"]);
    expect(ects(6)).toBe("6 ECTS");
    expect(ects(4.5)).toBe("4,5 ECTS");
    expect(percent(0.34)).toBe("34 %");
    expect(fileSize(1_234_567)).toBe("1,2 MB");
    expect(fileSize(340_000)).toBe("340 KB");
    // One unit in a list: "968 Bytes" stood beside "3 KB" (review o3).
    expect([fileSize(968), fileSize(12), fileSize(1_400), fileSize(0)]).toEqual(["1 KB", "1 KB", "1 KB", "0 KB"]);
    expect(pageRanges([[5, 7], [12, 12]])).toBe("S. 5–7, 12");
    expect(minutes(90)).toBe("1 Std. 30 Min.");
    expect(minutes(45)).toBe("45 Min.");
  });

  it("labels intervals under the rating buttons", () => {
    expect(interval(60_000)).toBe("1 Min.");
    expect(interval(10 * 60_000)).toBe("10 Min.");
    expect(interval(86_400_000)).toBe("1 Tag");
    expect(interval(4 * 86_400_000)).toBe("4 Tage");
    expect(interval(90 * 86_400_000)).toBe("3 Mon.");
    expect(interval(440 * 86_400_000)).toBe("1,2 J.");
  });

  it("says an interval after \"in\" in the dative, units spelt out, as VoiceOver reads a rating", () => {
    expect(inInterval(60_000)).toBe("in 1 Minute");
    expect(inInterval(10 * 60_000)).toBe("in 10 Minuten");
    expect(inInterval(60 * 60_000)).toBe("in 1 Stunde");
    expect(inInterval(2 * 60 * 60_000)).toBe("in 2 Stunden");
    expect(inInterval(86_400_000)).toBe("in 1 Tag");
    expect(inInterval(3 * 86_400_000)).toBe("in 3 Tagen");
    expect(inInterval(31 * 86_400_000)).toBe("in 1 Monat");
    expect(inInterval(90 * 86_400_000)).toBe("in 3 Monaten");
    expect(inInterval(45 * 86_400_000)).toBe("in 1,5 Monaten");
    expect(inInterval(365 * 86_400_000)).toBe("in 1 Jahr");
    expect(inInterval(440 * 86_400_000)).toBe("in 1,2 Jahren");
  });

  it("writes one unit format for assessment durations", () => {
    expect(assessment("Klausur 60-90 min")).toBe("Klausur 60–90 Min.");
    expect(assessment("Klausur (90 min)")).toBe("Klausur (90 Min.)");
    expect(assessment("Hausarbeit")).toBe("Hausarbeit");
  });

  it("writes instants in Berlin time", () => {
    expect(instant(berlinToUtc(TODAY, 14 * 60 + 32), TODAY)).toBe("14:32");
    expect(instant(berlinToUtc("2026-11-08", 9 * 60), TODAY)).toBe("gestern, 09:00");
  });
});

describe("cards for today", () => {
  it("names a deck's cards in one phrase and splits them as Anki does, zeros left out", () => {
    expect(cardsForToday(6)).toBe("6 Karten für heute");
    expect(cardsForToday(1)).toBe("1 Karte für heute");
    expect(cardKinds({ new: 2, learning: 1, review: 3 })).toBe("2 neu · 1 lernen · 3 fällig");
    expect(cardKinds({ new: 10, learning: 0, review: 0 })).toBe("10 neu");
  });
});

describe("keepParts", () => {
  it("breaks a meta line only between its parts, after the dot, except inside a long one", () => {
    expect(keepParts("Mo 12.10. · 10:15–11:45 · 1 Unterlage")).toBe("Mo\u00a012.10.\u00a0· 10:15\u2060–\u206011:45\u00a0· 1\u00a0Unterlage");
    expect(keepParts("Übung · Abgabetermin: 11. Nov 2026, 12:00")).toBe("Übung\u00a0· Abgabetermin: 11. Nov\u00a02026, 12:00");
  });

  it("never hyphenates inside a part, and keeps a number with its word in a long one (review o2)", () => {
    expect(keepParts("angemeldet · Prüfungsvorbereitung · heute")).toBe("angemeldet\u00a0· Prüfungsvorbereitung\u2060\u00a0· heute");
    expect(keepParts("Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10")).toBe("Kupferbau, Hörsaal\u00a025 statt Neue Aula, Hörsaal\u00a010");
    expect(keepParts("S100 Mathe · Mo 09.11. · Kupferbau, Hörsaal 21")).toContain("Kupferbau,\u00a0Hörsaal\u00a021");
  });

  it("keeps words up to a length from hyphens, so they move to the next line whole (\"Kartoffelsa-/lat\", review o2)", () => {
    expect(wholeWords("Maultaschen, Kartoffelsalat", 18)).toBe("Maultaschen, Kartoffelsalat\u2060");
    expect(wholeWords("Schweinerückensteakteller", 18)).toBe("Schweinerückensteakteller");
    expect(typeset(wholeWords("Beilagenbuffet"))).not.toContain("\u00ad");
  });

  it("leaves the word itself as written, its marker after it, so VoiceOver, Voice Control and search read one word", () => {
    // A joiner every ten letters split the word in names and text: "Schwerpunk|tbereiche", "Orientieru|ngsprüfung" (16.11.).
    for (const word of ["Schwerpunktbereiche", "Orientierungsprüfung", "MEILENSTEINE"]) {
      expect(keepParts(word)).toBe(`${word}\u2060`);
      expect(typeset(keepParts(word))).toBe(`${word}\u2060`);
    }
    expect(keepParts(keepParts("angemeldet · Prüfungsvorbereitung"))).toBe(keepParts("angemeldet · Prüfungsvorbereitung"));
    expect(typeset(`${wholeWords("Orientierungsprüfung")} Betriebswirtschaftslehre`)).toBe("Orientierungsprüfung\u2060 Be\u00adtriebs\u00adwirt\u00adschafts\u00adleh\u00adre");
  });

  it("lets a long list of numbers break after its commas (a number only stays with a word before it)", () => {
    expect(keepParts("neue Fassung · S. 2, 5, 9, 14, 17–19, 23, 31, 40–42, 47")).toBe("neue\u00a0Fassung\u00a0· S.\u00a02, 5, 9, 14, 17\u2060–\u206019, 23, 31, 40\u2060–\u206042, 47");
  });

  it("keeps only shorter parts whole for a narrow place, so a tile's line breaks after its dot (review o3)", () => {
    // "noch nichts abgehakt ·" was wider than an iPad portrait tile: the line broke before the dot.
    expect(keepParts("noch nichts abgehakt · 16 Karten", 16)).toBe("noch nichts abgehakt\u00a0· 16\u00a0Karten");
    expect(keepParts("Mi 10.02. · in 2 Tagen · 12:00", 16)).toBe("Mi\u00a010.02.\u00a0· in\u00a02\u00a0Tagen\u00a0· 12:00");
  });

  it("keeps no part or range whole that is wider than the line it is set in (large text on a phone)", () => {
    // At twice the size a phone row's text is about 160 pt: "Neue Aula, Audimax" broke "Au|dimax", "Raum geändert" "geänder|t".
    const row = { width: 160, size: 26 };
    expect(keepParts("Vorlesung · Neue Aula, Audimax", undefined, row)).toBe("Vorlesung · Neue Aula, Audimax");
    expect(keepParts("Raum geändert", undefined, { ...row, face: "semibold" })).toBe("Raum geändert");
    expect(keepParts("16:00–18:00 statt 14:00–16:00", undefined, { width: 120, size: 26 })).toBe("16:00–18:00 statt 14:00–16:00");
    // A number still stays with its word, and what fits stays whole as before.
    expect(keepParts("Brechtbau, Raum 037 statt Kupferbau, Hörsaal 23", undefined, row)).toBe("Brechtbau, Raum 037 statt Kupferbau, Hörsaal 23");
    const wide = { width: 600, size: 13 };
    for (const meta of ["Vorlesung · 08:00–10:00 · Neue Aula, Audimax", "Mo 12.10. · 10:15–11:45 · 1 Unterlage"]) {
      expect(keepParts(meta, undefined, wide)).toBe(keepParts(meta));
    }
  });

  it("breaks a file name at its joints only where it is wider than its line (ILIAS's names, large text on a phone)", () => {
    // "Vorlesung_4_Kerndichten_und_Hist|ogramme" broke inside a word at the standard size on a phone (text-fit sweep, 01.12.).
    const row = { width: 250, size: 15, face: "semibold" as const };
    expect(breakJoints("Vorlesung_4_Kerndichten_und_Histogramme", row)).toBe("Vorlesung_\u200b4_\u200bKerndichten_\u200bund_\u200bHistogramme");
    expect(breakJoints("Codes/Skripte/Daten/Aufzeichnungen aus dem Lab", { width: 150, size: 26 })).toBe(
      "Codes/\u200bSkripte/\u200bDaten/\u200bAufzeichnungen aus dem Lab",
    );
    // What fits, a name without joints and a line not measured stay as they are.
    expect(breakJoints("Klausur_2012", row)).toBe("Klausur_2012");
    // Its soft hyphens already break it where it is too wide, at the default size as before.
    expect(breakJoints("Video_22_Zusammenfassung_und_Ausblick", row)).toBe("Video_22_Zusammenfassung_und_Ausblick");
    expect(breakJoints("Folien Kapitel 3 – Optimierung univariater Funktionen", { width: 60, size: 30 })).toBe("Folien Kapitel 3 – Optimierung univariater Funktionen");
    expect(breakJoints("Vorlesung_4_Kerndichten_und_Histogramme")).toBe("Vorlesung_4_Kerndichten_und_Histogramme");
  });

  it("keeps a room whole except after its comma", () => {
    expect(keepRoom("Neue Aula, Hörsaal 10")).toBe("Neue\u00a0Aula, Hörsaal\u00a010");
    expect(keepRoom("Hörsaal 9")).toBe("Hörsaal\u00a09");
  });

  it("never breaks a range at its dash, also inside a long part", () => {
    expect(keepParts("in 2 Tagen · 17:00–18:00 · S100")).toBe("in\u00a02\u00a0Tagen\u00a0· 17:00\u2060–\u206018:00\u00a0· S100");
    expect(keepParts("So 15.11. – Di 17.11. · Ausstellung von 12:00–15:00")).toBe("So\u00a015.11.\u00a0–\u00a0Di\u00a017.11.\u00a0· Ausstellung von\u00a012:00\u2060–\u206015:00");
  });

  it("leaves a line kept once as it is (a dense row keeps every meta line, its caller may have)", () => {
    for (const meta of ["Mo 12.10. · 10:15–11:45 · 1 Unterlage", "hinterher · in 80 Tagen · 10:00–11:00 · 17 % verstanden", "So 15.11. – Di 17.11. · Ausstellung von 12:00–15:00", "neu · PDF"]) {
      expect(keepParts(keepParts(meta))).toBe(keepParts(meta));
    }
  });

  it("keeps \"17 % verstanden\", \"Prüfung Sa 30.01.\" and \"Hörsaal 25 (Kupferbau)\" on one line each", () => {
    expect(keepParts("hinterher · Prüfung Sa 30.01.")).toContain("Prüfung\u00a0Sa\u00a030.01.");
    expect(keepParts("Do 12.11. · 10:15–11:45 · Hörsaal 25 (Kupferbau)")).toContain("Hörsaal\u00a025\u00a0(Kupferbau)");
    expect(keepParts("in 80 Tagen · 10:00–11:00 · 17 % verstanden")).toContain("17\u00a0%\u00a0verstanden");
  });
});
