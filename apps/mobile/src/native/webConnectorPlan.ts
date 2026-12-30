/**
 * Web harness only: the stand-in connector's plan inbox (`webConnector.ts`), so the line „Von deinem Assistenten …“ on Heute and
 * in the Lernplan can be shot in every state. With `saConnector` `plan` claude.ai, connected nine days ago, sent a change two
 * hours ago: chapters 3, 4 and 5 of the demo's S100 understood and „Alles verstanden nach“ 60 %. `plan-new`: chatgpt.com, still
 * new, sent it, so it is listed only once "Neue Verbindung" is answered "Ja" (and „Nein, trennen“ deletes it); `plan-broken`: it is
 * sealed under another key, so it doesn't open; `plan-missing`: it names chapter 3 and a chapter 9 the list doesn't have;
 * `plan-decks`: it deletes the demo's S100 deck, sent as the link was made (the demo's decks come in just before, and a deck the
 * student wrote after the deletion was sent stays); `plan-decks-new`: chatgpt.com, still new, sent that; `plan-cards`: it renames
 * that deck, writes a card into it, rewrites one and deletes one; `plan-new-deck`: it sends the deck of the `deck` states the way an
 * app that takes card changes gets one; `plan-list`: it brings the chapters of a module that has none, two of them understood; `plan-list-late`: the same,
 * but only after the student had the time to ask for it, so the Lernplan's lock lights while they look. As the server, it lists a
 * change only to an app that announced plan changes (`PLAN_HEADER`; a deletion too, whatever level, as the server can't tell),
 * from a confirmed connection, and seals it with `sealPlanChange` and the K the app linked with.
 */
import {
  base64url,
  sealPlanChange,
  type CardsChange,
  type ChapterListChange,
  type Connection,
  type PlanChange,
  type PlanEntry,
} from "@studium-autopilot/connector/client";
import { berlinToday, semesterOfDate, type Clock } from "@studium-autopilot/core";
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
  "plan-list",
  "plan-list-late",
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
/** What `plan-list` brings: the demo's module without a chapter list or documents that hold one. */
export const WEB_LIST: Omit<ChapterListChange, "semester"> = {
  module: "E210",
  text: [
    "1 Spieltheorie · 32 S.",
    "2 Oligopol · 40 S.",
    "3 Asymmetrische Information · 36 S.",
    "4 Externe Effekte · 28 S.",
    "5 Öffentliche Güter · 24 S.",
    "6 Mechanismen und Auktionen · 34 S.",
  ].join("\n"),
  understood: 2,
  source: "Folien 00, S. 4",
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
  if (start === "plan-list" || start === "plan-list-late") return { v: 1, chapterList: { ...WEB_LIST, semester } };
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

/** How long after the link `plan-list-late` keeps its change back. */
const LATE_MS = 11_000;

export function webPlanInbox(start: WebPlanStart | null, clock: Clock, seal: ConnectorDeps["seal"]) {
  let waiting: { connection: string; sent: number; sealed: Uint8Array | null } | null = null;
  let listedFrom = 0;
  const listed = (link: PlanLink): PlanEntry[] => {
    if (clock.now() < listedFrom) return [];
    const sender =
      waiting && link.plan ? link.connections.find((connection) => connection.id === waiting?.connection) : undefined;
    return waiting && sender && !sender.new && sender.ended === null
      ? [{ id: WEB_PLAN_ID, connection: waiting.connection, sent: waiting.sent, expires: waiting.sent + 7 * DAY }]
      : [];
  };
  return {
    /** A link made: the change waits from the state's sender. */
    linked() {
      listedFrom = start === "plan-list-late" ? clock.now() + LATE_MS : 0;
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
