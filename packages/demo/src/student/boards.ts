/**
 * Boards on top of the demo, for the web harness alone (`saBoards`): a thesis page as a student's assistant would make it, and a
 * gym page with six weeks of entries, or still proposed. The normal demo has none, so App Review and the screenshots see the app
 * without them.
 */
import { addDays, berlinToday, weekday, type Board, type BoardEntry, type Clock } from "@studium-autopilot/core";

export const BOARD_SCENARIOS = ["thesis", "gym", "gym-new"] as const;
export type BoardScenario = (typeof BOARD_SCENARIOS)[number];

export interface DemoBoard {
  board: Board;
  state: "offered" | "on";
  from: { client: string; kind: "web" };
  onToday: boolean;
  entries: BoardEntry[];
}

const LIFTS = ["Bankdrücken", "Kniebeuge", "Kreuzheben", "Rudern"] as const;

const GYM: Board = {
  id: "gym",
  title: "Gym",
  symbol: "run",
  color: "teal",
  headline: { label: "Training diese Woche", log: "satz", fold: "days", over: "week", goal: 3 },
  logs: [
    {
      id: "satz",
      title: "Satz",
      fields: [
        { id: "uebung", label: "Übung", kind: "choice", options: LIFTS },
        { id: "gewicht", label: "Gewicht", kind: "number", unit: "kg", step: 2.5 },
        { id: "wdh", label: "Wiederholungen", kind: "number", step: 1 },
      ],
    },
  ],
  blocks: [
    { kind: "log", log: "satz" },
    {
      kind: "figures",
      items: [
        { label: "Sätze diese Woche", log: "satz", fold: "count", over: "week" },
        { label: "Trainings im Monat", log: "satz", fold: "days", over: "month" },
      ],
    },
    {
      kind: "chart",
      title: "Schwerster Satz",
      log: "satz",
      fold: "max",
      field: "gewicht",
      shape: "line",
      by: "day",
      split: "uebung",
    },
    { kind: "days", title: "Trainingstage", log: "satz" },
  ],
};

const THESIS: Board = {
  id: "bachelorarbeit",
  title: "Bachelorarbeit",
  symbol: "pencil",
  color: "violet",
  headline: { label: "Geschrieben", log: "schreiben", fold: "sum", field: "woerter", goal: 12_000 },
  logs: [
    {
      id: "schreiben",
      title: "Schreibzeit",
      fields: [
        { id: "woerter", label: "Wörter", kind: "number", step: 50 },
        { id: "kapitel", label: "Woran", kind: "text" },
      ],
    },
  ],
  blocks: [
    {
      kind: "figures",
      items: [
        { label: "Schreibtage diese Woche", log: "schreiben", fold: "days", over: "week", goal: 4 },
        { label: "Wörter pro Tag", log: "schreiben", fold: "avg", field: "woerter", over: "month" },
      ],
    },
    { kind: "log", log: "schreiben" },
    { kind: "chart", title: "Wörter", log: "schreiben", fold: "sum", field: "woerter", shape: "bars", by: "week" },
    {
      kind: "checklist",
      id: "schritte",
      title: "Bis zur Abgabe",
      repeat: "never",
      items: [
        { id: "thema", text: "Thema mit dem Lehrstuhl abgestimmt" },
        { id: "gliederung", text: "Gliederung abgegeben" },
        { id: "theorie", text: "Theorieteil im Entwurf" },
        { id: "daten", text: "Daten ausgewertet" },
        { id: "korrektur", text: "Korrektur gelesen" },
        { id: "abgabe", text: "Gebunden und abgegeben" },
      ],
    },
  ],
};

function gymEntries(clock: Clock): BoardEntry[] {
  const today = berlinToday(clock);
  const entries: BoardEntry[] = [];
  for (let ago = 42; ago >= 0; ago--) {
    const date = addDays(today, -ago);
    // Monday, Wednesday, Friday, with one week left out.
    if (![1, 3, 5].includes(weekday(date)) || (ago > 20 && ago < 27)) continue;
    const weeks = Math.floor((42 - ago) / 7);
    LIFTS.slice(0, weekday(date) === 3 ? 2 : 4).forEach((uebung, lift) => {
      for (let set = 0; set < 3; set++) {
        const gewicht = [60, 80, 100, 50][lift]! + 2.5 * (weeks + (set === 2 ? 1 : 0)) - (ago % 5 === 0 ? 2.5 : 0);
        const id = `0demo-${String(100 - ago)}-${lift}${set}`;
        entries.push({ id, log: "satz", date, values: { uebung, gewicht, wdh: 8 - set } });
      }
    });
  }
  return entries;
}

function thesisEntries(clock: Clock): BoardEntry[] {
  const today = berlinToday(clock);
  const parts = ["Einleitung", "Theorie", "Theorie", "Methodik"];
  const written = Array.from({ length: 24 }, (_, i): BoardEntry => {
    const ago = 58 - i * 2.5;
    return {
      id: `0demo-${String(100 + i)}`,
      log: "schreiben",
      date: addDays(today, -Math.floor(ago)),
      values: { woerter: 150 + ((i * 7) % 9) * 50, kapitel: parts[Math.floor(i / 6)]! },
    };
  });
  const ticks = ["thema", "gliederung"].map((item): BoardEntry => ({
    id: `schritte.${item}.once`,
    log: "schritte",
    date: addDays(today, -40),
    values: { done: 1 },
  }));
  return [...written, ...ticks];
}

export function demoBoards(clock: Clock, scenarios: readonly BoardScenario[]): DemoBoard[] {
  return scenarios.map((scenario): DemoBoard => {
    const from = { client: "claude.ai", kind: "web" } as const;
    if (scenario === "thesis")
      return { board: THESIS, state: "on", from, onToday: true, entries: thesisEntries(clock) };
    if (scenario === "gym") return { board: GYM, state: "on", from, onToday: true, entries: gymEntries(clock) };
    return { board: GYM, state: "offered", from, onToday: false, entries: [] };
  });
}
