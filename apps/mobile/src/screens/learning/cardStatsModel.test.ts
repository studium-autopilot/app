import { describe, expect, it } from "vitest";
import { collectionStats, HISTORY_DAYS, type HistoryDay } from "@studium-autopilot/core";
import {
  asideText,
  forecastAxis,
  forecastWindow,
  forecastDayText,
  heatLevel,
  heatmapDay,
  historyDayText,
  historySummary,
  maturity,
  sessionMinutes,
  statFigures,
  todayLine,
} from "./cardStatsModel";

const today = "2026-11-11";
const day = (reviews: number, correct = reviews, ms = 60_000): HistoryDay => ({ reviews, correct, newCards: 0, ms });

describe("heatmap", () => {
  it("shades by the share of the busiest day, in four steps", () => {
    expect([0, 1, 5, 6, 10, 20].map((v) => heatLevel(v, 20))).toEqual([0, 1, 1, 2, 2, 4]);
    expect(heatLevel(3, 0)).toBe(0);
  });

  it("puts today in the last column on its weekday, days after it and before the history nowhere", () => {
    // Wednesday: today is row 2 of the last of 3 columns; Monday of the first column is 16 days ago.
    expect(heatmapDay(3, 3, 182, 2, 2)).toBe(181);
    expect(heatmapDay(3, 3, 182, 2, 3)).toBeNull();
    expect(heatmapDay(3, 3, 182, 0, 0)).toBe(181 - 16);
    expect(heatmapDay(3, 3, 10, 0, 0)).toBeNull();
  });
});

describe("readouts", () => {
  it("say a day of the history and the last 30 days", () => {
    expect(historyDayText(day(34, 30, 12 * 60_000), today, today)).toBe("heute: 34 Karten · 88 % gewusst · 12 Min.");
    expect(historyDayText(day(1, 1, 5_000), "2026-11-10", today)).toBe("gestern: 1 Karte · 100 % gewusst · 1 Min.");
    expect(historyDayText(day(0), "2026-11-03", today)).toBe("Di 03.11.: nichts gelernt");
    expect(historySummary([day(5), day(0), day(3)], 30, "30 Tage")).toBe("30 Tage: 8 Karten an 2 Tagen");
    // Named as the grid spans it, over only the days it shows.
    expect(historySummary([day(5), day(0), day(3)], 2, "1 Woche")).toBe("1 Woche: 3 Karten an 1 Tag");
    expect(historySummary([day(0)], 7, "1 Woche")).toBe("1 Woche: nichts gelernt");
  });

  it("say a day of the forecast and mark the weeks on its axis", () => {
    expect(forecastDayText([4, 1, 12], 1, today)).toBe("morgen: 1 Karte");
    expect(forecastDayText([4, 1, 12], 2, today)).toBe("Fr 13.11.: 12 Karten");
    expect(forecastAxis(31, today).map((a) => a.text)).toEqual(["heute", "18.11.", "25.11.", "02.12."]);
    // A label stays in the chart's first four fifths: nine days keep their second week's, eight don't.
    expect(forecastAxis(9, today).map((a) => a.index)).toEqual([0, 7]);
    expect(forecastAxis(8, today).map((a) => a.index)).toEqual([0]);
  });
});

describe("today", () => {
  it("shows the forecast up to its last day with cards, at least a week", () => {
    // Ten days of cards fill the chart: no empty week after them (review o2 #8).
    expect(forecastWindow([3, 0, 1, 0, 0, 0, 0, 0, 0, 2, ...Array(21).fill(0)])).toBe(10);
    expect(forecastWindow([3, 1, ...Array(29).fill(0)])).toBe(7);
    expect(forecastWindow(Array(31).fill(0))).toBe(7);
    expect(forecastWindow([...Array(30).fill(0), 4])).toBe(31);
  });

  it("spreads the forecast over two weeks across a wide iPad (review o3: 38 % of the page empty)", () => {
    expect(forecastWindow([3, 1, 0, 1, 0, 0, 0, 1, 1, 2, ...Array(21).fill(0)], 14)).toBe(14);
    expect(forecastWindow([...Array(20).fill(0), 4, ...Array(10).fill(0)], 14)).toBe(21);
    expect(forecastWindow([3, 1], 14)).toBe(2);
  });

  it("splits today's cards as Anki does and says how long they take", () => {
    // Under five answers: 8 s each; a new card twice with one learning step.
    expect(sessionMinutes({ new: 10, learning: 1, review: 6 }, [], 1)).toBe(Math.ceil((8 * 27) / 60));
    // 20 answers in 400 s: 20 s each.
    expect(sessionMinutes({ new: 0, learning: 0, review: 3 }, [day(20, 20, 400_000)], 2)).toBe(1);
    expect(sessionMinutes({ new: 0, learning: 0, review: 0 }, [], 2)).toBe(0);
    expect(todayLine({ new: 10, learning: 0, review: 6 }, [], 9)).toEqual({ done: false, text: "10 neu · 6 fällig · etwa 9 Min." });
  });

  it("says when the next cards come once today is done", () => {
    const none = { new: 0, learning: 0, review: 0 };
    expect(todayLine(none, [0, 2, 3], 0)).toEqual({ done: true, text: "morgen 2 Karten" });
    expect(todayLine(none, [0, 0, 0, 5], 0)).toEqual({ done: true, text: "in 7 Tagen 5 Karten" });
    expect(todayLine(none, [0, 0], 0)).toEqual({ done: true, text: "nichts in den nächsten 7 Tagen" });
  });
});

describe("figures", () => {
  it("give today, recall against the target, tomorrow with the week, the days in a row, and the cards by maturity", () => {
    const stats = collectionStats([], new Map(), [], 20_400, 4);
    expect(stats.history).toHaveLength(HISTORY_DAYS);
    const figures = statFigures({ ...stats, today: day(20, 17), retention: { correct: 9, total: 10 }, forecast: [3, 5, 1, 0, 0, 0, 0, 2], streak: 1 }, 0.9);
    expect(figures).toEqual([
      { label: "heute", value: "20", sub: "85 % gewusst" },
      { label: "behalten", value: "90 %", sub: "Ziel 90 %" },
      { label: "morgen fällig", value: "5", sub: "7 Tage: 8" },
      { label: "Tage in Folge", value: "1" },
    ]);
    // Nothing learned and nothing due: no figure with "0" or "–".
    expect(statFigures(stats, 0.85)).toEqual([]);
    expect(statFigures({ ...stats, forecast: [0, 0, 0, 4] }, 0.9)).toEqual([{ label: "morgen fällig", value: "0", sub: "7 Tage: 4" }]);
    const inventory = { new: 40, learning: 3, young: 25, mature: 12, suspended: 2, paused: 5 };
    expect(maturity({ ...stats, inventory }).map((m) => m.value)).toEqual([40, 3, 25, 12]);
    expect(asideText({ ...stats, inventory, leeches: 1 })).toBe("2 ausgesetzt · 5 pausiert");
  });
});
