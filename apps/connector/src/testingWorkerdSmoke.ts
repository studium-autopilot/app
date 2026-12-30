/** Representative MCP tool-call payloads and smoke worker bootstrap for workerdSmoke.test.ts. */
import { addDays, berlinToday, systemClock, weekday, type IsoDate } from "@studium-autopilot/core";
import { ANALYTICS, apnsSecrets, fcmSecrets, outside, type Outside } from "./testingOutside";
import { startProduction, type Production } from "./testingWorkerd";

export const ORIGIN = "https://mcp.studium-autopilot.de";
export const ANSWER_WITHIN_MS = 15_000;
export const IPHONE = { kind: "apns", token: "ab".repeat(32), sandbox: false } as const;
export const ANDROID = { kind: "fcm", token: `fcm-token-${"x".repeat(40)}` } as const;
export const CENTRAL_WEEK = "2026-11-16";
let mealDay: IsoDate = berlinToday(systemClock);
while (weekday(mealDay) > 5) mealDay = addDays(mealDay, 1);

export const OPEN_CALLS: Record<string, Record<string, unknown>> = {
  dates: { from: CENTRAL_WEEK, days: 180 },
  timetable: { module: "B110", from: CENTRAL_WEEK, days: 7 },
  mensa: { canteen: "morgenstelle", date: mealDay },
};
export const PERSONAL_CALLS: Record<string, Record<string, unknown>> = {
  overview: { days: 3 },
  timetable: {},
  dates: {},
  study_progress: {},
  study_plan: {},
  documents: {},
  todos: {},
  mensa: { canteen: "morgenstelle", date: mealDay },
  send_flashcards: { title: "Vokabeln", cards: "# Kapitel 1\nHaus :: house\n\nDer {{c1::Hund}} bellt." },
  update_study_plan: { module: "S100", understood: "3.2", share: 60 },
  delete_flashcards: { decks: "deck-mathe" },
  flashcards: { deck: "deck-mathe" },
  update_flashcards: { deck: "deck-mathe", cards: "Haus :: house", delete: "k00000c" },
  add_chapter_list: { module: "E210", chapters: "1 Spieltheorie\n2 Oligopol", understood: 1 },
  search_documents: { query: "lagrange" },
  read_document: { document: "9001", from_page: 2 },
  get_document: { document: "9001", pages: "1-2" },
};

export async function bootSmokeWorker(): Promise<{ world: Outside; worker: Production }> {
  const fcm = await fcmSecrets();
  const world = outside(fcm.publicKey);
  const worker = await startProduction(world.handle, {
    SYNC_RELAY: "on",
    ANDROID_KEY_APP: `io.github.pdotwalt.studiumautopilot:${"5a".repeat(32)}`,
    SYNC_OPEN: "12x4",
    LINK_OPEN: "12x4",
    ...ANALYTICS,
    ...(await apnsSecrets()),
    ...fcm.secrets,
  });
  return { world, worker };
}
