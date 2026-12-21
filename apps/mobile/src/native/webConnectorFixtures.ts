/**
 * Web harness only (`expoDeps.web.ts`): a stand-in for the AI connector in the page's memory, so the KI-Assistenten screens can be
 * shot in every state without a server or App Attest. It answers `/v1/*` as the real one does (the shapes of
 * `@studium-autopilot/connector/client`), takes any attestation and opens no snapshot. Every page load is a new install (memory
 * database), so the page links through the screens. Without `saConnector`, four seconds after a pairing code the next look at
 * the link finds claude.ai connected and new, as if the student had typed the code. `saConnector` (web-shot `--connector`) sets
 * what the server knows instead: a link made here starts with claude.ai, connected nine days ago, and chatgpt.com, new
 * (`connected`), the same with a connection that ended unseen (`ended`); or the device has no App Attest (`unsupported`), or the
 * server is unreachable (`offline`); or claude.ai connects as without it but the server can't end a connection (`end-fails`:
 * Trennen answers 503), or sealing throws on this device (`seal-fails`, as expo-crypto's native AES might). With a deck: claude.ai,
 * connected nine days ago, sent one two hours ago, and chatgpt.com is connected too (`deck`); chatgpt.com, new, sent it, so it is
 * listed only once "Neue Verbindung" is answered "Ja", and "Nein, trennen" deletes it (`deck-new`); or the deck is sealed under
 * another key, so it doesn't open (`deck-broken`). The deck is sealed as the server seals it, with the K the app linked with
 * (`sealDeck`). As the server, it lists a deck only to an app that announces decks on that call (`DECKS_HEADER`), which the app does from the moment
 * it links. A Lernplan change waits the same way in the `plan` states (`webConnectorPlan.ts`). Sealing comes from the caller: the
 * page passes expo-crypto's (`sealing.ts`), tests Node's. The documents' text pack is kept as put (`text-off`: a server without
 * text storage, 503 `text_off`). Linking refused, each as the server refuses it (docs/connector.md › App Attest, › Limits):
 * `link-off` (App Attest off, 403 `app_attest_off`), `link-refused` (403 `device_not_verified`), `link-expired` (403
 * `challenge_expired`), `link-used` (409 `challenge_used`), `link-full` (503 `connector_full`), `link-today` (503 `links_today`),
 * `link-open-today` (503 `open_links_today`); `apple`: App Attest doesn't answer on this device. A device that links through
 * gates, as an Android does (`linkGates.ts`): `key-fails`, its key attestation fails on the device; `work-fails`, it has no key
 * attestation and refuses the work the server asks. A sign-in to approve in the app is answered by `webConnectorApproval.ts`.
 */

import { OPEN_KIND, PLAN_HEADER, type Connection, type DeckPayload } from "@studium-autopilot/connector/client";
import type { CreationProof } from "@studium-autopilot/relay";

import { type WebPlanStart } from "./webConnectorPlan";

export type WebConnectorStart =
  | "connected"
  | "ended"
  | "unsupported"
  | "offline"
  | "end-fails"
  | "seal-fails"
  | "deck"
  | "deck-new"
  | "deck-broken"
  | "text-off"
  | WebLinkRefusal
  | "apple"
  | "key-fails"
  | "work-fails"
  | WebPlanStart
  | null;

/** Invented: a deck on a first-semester topic of the demo's S100, with a cloze, a reversed card, two chapters and a line kept with a remark. */
export const WEB_DECK: DeckPayload = {
  v: 1,
  title: "Optimierung unter Nebenbedingungen",
  module: "S100",
  chapters: ["Lagrange", "Kuhn-Tucker"],
  notes: [
    ["basic", "Lagrange-Funktion für max f(x, y) unter g(x, y) = c", "L = f(x, y) − λ · (g(x, y) − c)", 0],
    [
      "basic",
      "Was misst der Lagrange-Multiplikator λ?",
      "Wie stark der optimale Wert steigt, wenn die Nebenbedingung um eine Einheit gelockert wird.",
      0,
    ],
    ["reversed", "Stationärer Punkt", "Ein Punkt, an dem alle partiellen Ableitungen null sind", 0],
    ["cloze", "Im Optimum gilt {{c1::∇f = λ · ∇g}}.", "", 0],
    [
      "basic",
      "Bedingung zweiter Ordnung bei zwei Variablen",
      "Die geränderte Hesse-Matrix entscheidet über Maximum oder Minimum.",
      0,
    ],
    ["basic", "Komplementärer Schlupf", "λ · (g(x) − c) = 0: Entweder bindet die Nebenbedingung, oder λ ist null.", 1],
    ["cloze", "Bei g(x) ≤ c ist im Maximum {{c1::λ ≥ 0}}.", "", 1],
  ],
  lines: [[14, "mergedLine"]],
};
export const WEB_DECK_ID = "deckWeb000000000000000";

/** As the server: plan changes are announced with `1` (deletions in them by a header of their own, which the stand-in ignores). */
export const planAnnounced = (headers: Record<string, string>) => headers[PLAN_HEADER] === "1";

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const WEB_LINK = "webLink000000000000000";
/** Every student's places for connections, as the server lists them (`MAX_GRANTS`). */
export const MAX_CONNECTIONS = 3;

export interface Link {
  id: string;
  created: number;
  uploaded: number | null;
  checked: number | null;
  /** A code was issued then: the next look 4 s later finds claude.ai. */
  pairedAt: number | null;
  connections: Connection[];
  /** K as the app sent it. */
  key: Uint8Array;
  deck: { connection: string; sent: number; sealed: Uint8Array | null } | null;
  /** The app announced that it shows sent decks; until then the answers carry none. */
  decks: boolean;
  /** The app announced that it applies plan changes; until then the answers carry none. */
  plan: boolean;

  /** The documents' text pack the app put, sealed, and when (docs/connector.md › Document text). */
  text: { pack: Uint8Array; at: number } | null;
}

export const json = (status: number, body: unknown, retryAfter: number | null = null) => ({
  status,
  body: JSON.stringify(body),
  retryAfter,
});

/** A device whose one gate of `kind` gives no proof: Android's keystore failing (`android-key`), or work it won't try (`open`). */
export const failingGate = (kind: string): CreationProof => ({
  creation: () => ({ kind: "gate", gate: { kind, prove: async () => ({ kind: "failed", reason: "gate-failed" }) } }),
});
export const GATED = { "key-fails": "android-key", "work-fails": OPEN_KIND } as const;

/** The starts whose `POST /v1/link` (`link-off`: its challenge) the server refuses, and how. */
export const LINK_REFUSALS = {
  "link-off": json(403, { error: "app_attest_off" }),
  "link-refused": json(403, { error: "device_not_verified" }),
  "link-expired": json(403, { error: "challenge_expired" }),
  "link-used": json(409, { error: "challenge_used" }),
  "link-full": json(503, { error: "connector_full", retry_after: 86_400 }, 86_400),
  "link-today": json(503, { error: "links_today", retry_after: 3_600 }, 3_600),
  "link-open-today": json(503, { error: "open_links_today", retry_after: 3_600 }, 3_600),
} as const;
export type WebLinkRefusal = keyof typeof LINK_REFUSALS;
export const WEB_LINK_REFUSALS = Object.keys(LINK_REFUSALS) as WebLinkRefusal[];
export const linkRefusal = (start: WebConnectorStart) =>
  start !== null && start in LINK_REFUSALS ? LINK_REFUSALS[start as WebLinkRefusal] : null;

/** The states `saConnector` (web) and `-saConnector` (simulator screenshot builds, `expoDeps.ts`) may name. */
export const WEB_CONNECTOR_STARTS: readonly string[] = [
  ...[
    "connected",
    "ended",
    "unsupported",
    "offline",
    "end-fails",
    "seal-fails",
    "deck",
    "deck-new",
    "deck-broken",
    "plan",
    "plan-new",
    "plan-broken",
    "plan-missing",
    "plan-decks",
    "plan-decks-new",
    "text-off",
  ],
  ...WEB_LINK_REFUSALS,
  "apple",
  "key-fails",
  "work-fails",
];

export function code(n: number): string {
  const text = `K7QM4XPA${String(n % 100).padStart(2, "0")}`;
  return `${text.slice(0, 4)}-${text.slice(4, 8)}-${text.slice(8)}`;
}
