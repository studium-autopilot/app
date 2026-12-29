/**
 * Web harness only: the stand-in connector's plan inbox (`webConnector.ts`), so the line „Von deinem Assistenten …“ on Heute and
 * in the Lernplan can be shot in every state. With `saConnector` `plan` claude.ai, connected nine days ago, sent a change two
 * hours ago: chapters 3, 4 and 5 of the demo's S100 understood and „Alles verstanden nach“ 60 %. `plan-new`: chatgpt.com, still
 * new, sent it, so it is listed only once "Neue Verbindung" is answered "Ja" (and „Nein, trennen“ deletes it); `plan-broken`: it is
 * sealed under another key, so it doesn't open; `plan-missing`: it names chapter 3 and a chapter 9 the list doesn't have;
 * `plan-decks`: it deletes the demo's S100 deck, sent as the link was made (the demo's decks come in just before, and a deck the
 * student wrote after the deletion was sent stays); `plan-decks-new`: chatgpt.com, still new, sent that; `plan-cards`: it renames
 * that deck, writes a card into it, rewrites one and deletes one; `plan-new-deck`: it sends the deck of the `deck` states the way an
 * app that takes card changes gets one; `plan-page`: it proposes a page of the student's own with two entries; `plan-page-more`: it adds two sets to
 * the gym page of `--boards gym`. As the server, it lists a
 * change only to an app that announced plan changes (`PLAN_HEADER`; a deletion too, whatever level, as the server can't tell),
 * from a confirmed connection, and seals it with `sealPlanChange` and the K the app linked with.
 */
import {
  base64url,
  sealPlanChange,
  type CardsChange,
  type Connection,
  type PlanChange,
  type PlanEntry,
} from "@studium-autopilot/connector/client";
import { berlinToday, semesterOfDate, type Board, type Clock } from "@studium-autopilot/core";
import type { ConnectorDeps } from "../services/connector/deps";
import { WEB_DECK } from "./webConnectorDeck";

export const WEB_PLAN_STARTS = [
  "plan",
  "plan-new",
  "plan-broken",
  "plan-missing",
  "plan-decks",
  "plan-decks-new",
  "plan-cards",
  "plan-new-deck",
  "plan-page",
  "plan-page-more",
] as const;
export type WebPlanStart = (typeof WEB_PLAN_STARTS)[number];
/** The states whose change must be newer than the demo's decks, which come in just before the link is made. */
const FRESH: readonly WebPlanStart[] = ["plan-decks", "plan-decks-new", "plan-cards"];
/** The states whose change a new connection sent. */
export const WEB_PLAN_NEW: readonly WebPlanStart[] = ["plan-new", "plan-decks-new"];
/** The demo's S100 deck (`packages/demo`), which `plan-decks` deletes. */
export const WEB_DELETED_DECK = "demo-deck-s100";
/** What `plan-cards` does to that deck: its notes' ids are fixed (`packages/demo/src/student/decks.ts`). */
export const WEB_CARDS: CardsChange = {
  deck: WEB_DELETED_DECK,
  title: "Mathe für die Klausur",
  chapters: ["Optimierung"],
  notes: [
    [null, "basic", "Wann ist ein stationärer Punkt ein Sattelpunkt?", "Wenn die Hesse-Matrix dort indefinit ist.", 0],
    ["kds1006", "basic", "Ableitung von ln(x) für x > 0", "1/x", null],
  ],
  remove: ["kds1003"],
};
/** The page `plan-page` proposes. */
export const WEB_PAGE: Board = {
  id: "leseliste",
  title: "Leseliste",
  symbol: "book",
  color: "pink",
  headline: { label: "Seiten diese Woche", log: "gelesen", fold: "sum", field: "seiten", over: "week", goal: 60 },
  logs: [
    {
      id: "gelesen",
      title: "Gelesen",
      fields: [
        { id: "text", label: "Text", kind: "choice", options: ["Mankiw", "Aufsatz Akerlof", "Skript"] },
        { id: "seiten", label: "Seiten", kind: "number", step: 5 },
      ],
    },
  ],
  blocks: [
    { kind: "log", log: "gelesen" },
    {
      kind: "chart",
      title: "Seiten pro Woche",
      log: "gelesen",
      fold: "sum",
      field: "seiten",
      shape: "bars",
      by: "week",
    },
  ],
};
export const WEB_PLAN_ID = "planWeb000000000000000";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The change of each state, in the demo's semester of the day: S100's chapters are numbered 1 to 8, and 1 and 2 are ticked. */
export function webPlanChange(start: WebPlanStart, clock: Clock): PlanChange {
  const semester = semesterOfDate(berlinToday(clock));
  if (start === "plan-missing") return { v: 1, module: "S100", semester, understood: ["3", "9"] };
  if (start === "plan-decks" || start === "plan-decks-new") return { v: 1, deleteDecks: [WEB_DELETED_DECK] };
  if (start === "plan-new-deck") return { v: 1, newDeck: WEB_DECK };
  if (start === "plan-page") {
    const day = berlinToday(clock);
    const read = (text: string, seiten: number) => ({ log: "gelesen", date: day, values: { text, seiten } });
    return { v: 1, board: { id: WEB_PAGE.id, layout: WEB_PAGE, entries: [read("Mankiw", 20), read("Skript", 15)] } };
  }
  if (start === "plan-page-more") {
    const set = (uebung: string, gewicht: number, wdh: number) => ({
      log: "satz",
      date: berlinToday(clock),
      values: { uebung, gewicht, wdh },
    });
    return { v: 1, board: { id: "gym", entries: [set("Rudern", 55, 10), set("Rudern", 57.5, 8)] } };
  }
  if (start === "plan-cards") return { v: 1, cards: WEB_CARDS };
  return { v: 1, module: "S100", semester, understood: ["3", "4", "5"], share: 60 };
}

/** What the stand-in knows of a link for its plan inbox. */
export interface PlanLink {
  id: string;
  key: Uint8Array;
  connections: Connection[];
  /** The app announced that it applies plan changes. */
  plan: boolean;
}

const response = (status: number, body: unknown = null) => ({
  status,
  body: body === null ? "" : JSON.stringify(body),
  retryAfter: null,
});

export function webPlanInbox(start: WebPlanStart | null, clock: Clock, seal: ConnectorDeps["seal"]) {
  let waiting: { connection: string; sent: number; sealed: Uint8Array | null } | null = null;
  const listed = (link: PlanLink): PlanEntry[] => {
    const from =
      waiting && link.plan ? link.connections.find((connection) => connection.id === waiting?.connection) : undefined;
    return waiting && from && !from.new && from.ended === null
      ? [{ id: WEB_PLAN_ID, connection: waiting.connection, sent: waiting.sent, expires: waiting.sent + 7 * DAY }]
      : [];
  };
  return {
    /** A link made: the change waits from the state's sender. */
    linked() {
      if (start)
        waiting = {
          connection: WEB_PLAN_NEW.includes(start) ? "grant-chatgpt.com" : "grant-claude.ai",
          sent: clock.now() - (FRESH.includes(start) ? 0 : 2 * HOUR),
          sealed: null,
        };
    },
    /** What the listings carry for this link: `plan` only for one whose app announced it, as the server answers. */
    listing: (link: PlanLink) => (link.plan ? { plan: listed(link) } : {}),
    /** Trennen: what the connection sent goes with it. */
    ended(grant: string) {
      if (waiting?.connection === grant) waiting = null;
    },
    /** `GET` and `DELETE /v1/plan/:id`; null for any other path. */
    async answer(method: string, path: string, link: PlanLink) {
      if (!path.startsWith("/v1/plan/")) return null;
      const [entry] = listed(link);
      if (!entry || path !== `/v1/plan/${WEB_PLAN_ID}` || !waiting || !start)
        return response(404, { error: "not_found" });
      if (method === "DELETE") {
        waiting = null;
        return response(204);
      }
      const key = start === "plan-broken" ? new Uint8Array(32).fill(9) : link.key;
      waiting.sealed ??= await sealPlanChange(seal, key, link.id, WEB_PLAN_ID, webPlanChange(start, clock));
      return method === "GET"
        ? response(200, { ...entry, sealed: base64url(waiting.sealed) })
        : response(404, { error: "not_found" });
    },
  };
}
