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
import type { Clock } from "@studium-autopilot/core";
import { base64url, DECKS_HEADER, fromBase64url, OPEN_KIND, PLAN_DELETES_DECKS, PLAN_HEADER, sealDeck, type AppHttp, type Connection, type DeckPayload } from "@studium-autopilot/connector/client";
import type { CreationProof } from "@studium-autopilot/relay";
import type { ConnectorDeps } from "../services/connector/deps";
import { CONNECTOR_ORIGIN } from "../services/connector/deps";
import { webApprovals } from "./webConnectorApproval";
import { WEB_PLAN_STARTS, webPlanInbox, type WebPlanStart } from "./webConnectorPlan";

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
    ["basic", "Was misst der Lagrange-Multiplikator λ?", "Wie stark der optimale Wert steigt, wenn die Nebenbedingung um eine Einheit gelockert wird.", 0],
    ["reversed", "Stationärer Punkt", "Ein Punkt, an dem alle partiellen Ableitungen null sind", 0],
    ["cloze", "Im Optimum gilt {{c1::∇f = λ · ∇g}}.", "", 0],
    ["basic", "Bedingung zweiter Ordnung bei zwei Variablen", "Die geränderte Hesse-Matrix entscheidet über Maximum oder Minimum.", 0],
    ["basic", "Komplementärer Schlupf", "λ · (g(x) − c) = 0: Entweder bindet die Nebenbedingung, oder λ ist null.", 1],
    ["cloze", "Bei g(x) ≤ c ist im Maximum {{c1::λ ≥ 0}}.", "", 1],
  ],
  lines: [[14, "mergedLine"]],
};
export const WEB_DECK_ID = "deckWeb000000000000000";

/** As the server: `2` announces plan changes too, which may also delete decks. */
const planAnnounced = (headers: Record<string, string>) => headers[PLAN_HEADER] === "1" || headers[PLAN_HEADER] === PLAN_DELETES_DECKS;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WEB_LINK = "webLink000000000000000";
/** Every student's places for connections, as the server lists them (`MAX_GRANTS`). */
const MAX_CONNECTIONS = 3;

interface Link {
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
  /** It announced that those may delete decks (`PLAN_DELETES_DECKS`). */
  deletes: boolean;
  /** The documents' text pack the app put, sealed, and when (docs/connector.md › Document text). */
  text: { pack: Uint8Array; at: number } | null;
}

const json = (status: number, body: unknown, retryAfter: number | null = null) => ({ status, body: JSON.stringify(body), retryAfter });

/** A device whose one gate of `kind` gives no proof: Android's keystore failing (`android-key`), or work it won't try (`open`). */
const failingGate = (kind: string): CreationProof => ({ creation: () => ({ kind: "gate", gate: { kind, prove: async () => ({ kind: "failed", reason: "gate-failed" }) } }) });
const GATED = { "key-fails": "android-key", "work-fails": OPEN_KIND } as const;

/** The starts whose `POST /v1/link` (`link-off`: its challenge) the server refuses, and how. */
const LINK_REFUSALS = {
  "link-off": json(403, { error: "app_attest_off" }),
  "link-refused": json(403, { error: "device_not_verified" }),
  "link-expired": json(403, { error: "challenge_expired" }),
  "link-used": json(409, { error: "challenge_used" }),
  "link-full": json(503, { error: "connector_full", retry_after: 86_400 }, 86_400),
  "link-today": json(503, { error: "links_today", retry_after: 3_600 }, 3_600),
  "link-open-today": json(503, { error: "open_links_today", retry_after: 3_600 }, 3_600),
} as const;
type WebLinkRefusal = keyof typeof LINK_REFUSALS;
export const WEB_LINK_REFUSALS = Object.keys(LINK_REFUSALS) as WebLinkRefusal[];
const linkRefusal = (start: WebConnectorStart) => (start !== null && start in LINK_REFUSALS ? LINK_REFUSALS[start as WebLinkRefusal] : null);

/** The states `saConnector` (web) and `-saConnector` (simulator screenshot builds, `expoDeps.ts`) may name. */
export const WEB_CONNECTOR_STARTS: readonly string[] = [
  ...["connected", "ended", "unsupported", "offline", "end-fails", "seal-fails", "deck", "deck-new", "deck-broken", "plan", "plan-new", "plan-broken", "plan-missing", "plan-decks", "text-off"],
  ...WEB_LINK_REFUSALS,
  "apple",
  "key-fails",
  "work-fails",
];

function code(n: number): string {
  const text = `K7QM4XPA${String(n % 100).padStart(2, "0")}`;
  return `${text.slice(0, 4)}-${text.slice(4, 8)}-${text.slice(8)}`;
}

export function webConnector(clock: Clock, start: WebConnectorStart, sealing: Pick<ConnectorDeps, "seal" | "open" | "sha256">): ConnectorDeps {
  let link: Link | null = null;
  let codes = 0;
  const now = () => clock.now();
  const seen = (since: number, client: string, extra: Partial<Connection> = {}): Connection => ({
    id: `grant-${client}`,
    client,
    kind: "web",
    since,
    refreshed: since + HOUR,
    new: false,
    ended: null,
    ...extra,
  });
  const withDeck = start === "deck" || start === "deck-new" || start === "deck-broken";
  const planStart = WEB_PLAN_STARTS.find((state) => state === start) ?? null;
  const inbox = webPlanInbox(planStart, clock, sealing.seal);
  const approvals = webApprovals();
  const known = (): Connection[] =>
    withDeck || planStart
      ? [seen(now() - 9 * DAY, "claude.ai"), seen(now() - 3 * HOUR, "chatgpt.com", start === "deck-new" || start === "plan-new" ? { new: true, refreshed: null } : {})]
      : start === "connected" || start === "ended"
      ? [
          seen(now() - 9 * DAY, "claude.ai"),
          seen(now() - 3 * HOUR, "chatgpt.com", { new: true, refreshed: null }),
          ...(start === "ended" ? [seen(now() - DAY - 2 * HOUR, "claude.ai", { id: "grant-ended", kind: "local", new: true, ended: now() - DAY, refreshed: null })] : []),
        ]
      : [];
  // As the server sends them (`linkApi.ts`): `new` and `ended` only where they hold.
  const listed = () =>
    (link?.connections ?? []).map(({ new: unseen, ended, ...connection }) => ({ ...connection, ...(unseen ? { new: true } : {}), ...(ended !== null ? { ended } : {}) }));
  // As the server lists a deck: only from a connection the student confirmed (`acknowledged_at`), to an app that announced decks.
  const listedDecks = () => {
    const deck = link?.decks ? link.deck : null;
    const from = deck ? link?.connections.find((connection) => connection.id === deck.connection) : undefined;
    return deck && from && !from.new && from.ended === null ? [{ id: WEB_DECK_ID, connection: deck.connection, sent: deck.sent, expires: deck.sent + 14 * DAY }] : [];
  };
  const sealedDeck = async (held: Link) => {
    const deck = held.deck;
    if (!deck) return null;
    const key = start === "deck-broken" ? new Uint8Array(32).fill(9) : held.key;
    deck.sealed ??= await sealDeck(sealing.seal, key, held.id, WEB_DECK_ID, WEB_DECK);
    return deck.sealed;
  };
  // As the server answers: the places (every student's 3), and `decks` only for a link whose app announced them.
  const listing = () => ({ connections: listed(), max_connections: MAX_CONNECTIONS, ...(link?.decks ? { decks: listedDecks() } : {}), ...(link ? inbox.listing(link) : {}) });
  const lookAtLink = () => {
    const pairs = start === null || start === "end-fails" || start === "seal-fails";
    if (pairs && link?.pairedAt != null && now() - link.pairedAt >= 4_000 && !link.connections.some((connection) => connection.id === "grant-new")) {
      link.connections.push(seen(now(), "claude.ai", { id: "grant-new", new: true, refreshed: null }));
      link.pairedAt = null;
    }
  };
  const issue = () => {
    codes += 1;
    if (link) link.pairedAt = now();
    return { code: code(codes), code_expires_at: now() + 10 * 60_000 };
  };

  const http: AppHttp = async ({ method, url, headers, body }) => {
    if (start === "offline") return null;
    const path = url.slice(CONNECTOR_ORIGIN.length);
    const route = `${method} ${path}`;
    if (route === "POST /v1/link/challenge" && start === "link-off") return linkRefusal(start);
    if (route === "POST /v1/link/challenge") return json(200, { challenge: `${WEB_LINK}.${now() + 300_000}.web`, expires_at: now() + 300_000 });
    if (route === "POST /v1/link" && linkRefusal(start)) return linkRefusal(start);
    if (route === "POST /v1/link") {
      const key = fromBase64url(typeof body === "string" ? ((JSON.parse(body) as { key?: string }).key ?? "") : "") ?? new Uint8Array(32);
      const sender = start === "deck-new" ? "grant-chatgpt.com" : "grant-claude.ai";
      const deck = withDeck ? { connection: sender, sent: now() - 2 * HOUR, sealed: null } : null;
      link = {
        id: `${WEB_LINK}${codes}`,
        created: now(),
        uploaded: null,
        checked: null,
        pairedAt: null,
        connections: known(),
        key,
        deck,
        decks: headers[DECKS_HEADER] === "1",
        plan: planAnnounced(headers),
        deletes: headers[PLAN_HEADER] === PLAN_DELETES_DECKS,
        text: null,
      };
      inbox.linked();
      return json(201, { link_id: link.id, ...issue(), connector_url: `${CONNECTOR_ORIGIN}/mcp`, max_connections: MAX_CONNECTIONS });
    }
    if (!link || !(headers.authorization ?? "").startsWith(`Bearer ${link.id}.`)) return json(404, { error: "not_found" });
    lookAtLink();
    // As the server: the link follows what the app installed now announces on each call.
    link.decks = headers[DECKS_HEADER] === "1";
    link.plan = link.decks && planAnnounced(headers);
    link.deletes = link.plan && headers[PLAN_HEADER] === PLAN_DELETES_DECKS;
    const grant = /^\/v1\/link\/grant\/([^/]+)(\/acknowledge)?$/.exec(path);
    if (grant) {
      const id = decodeURIComponent(grant[1] ?? "");
      const found = link.connections.find((connection) => connection.id === id);
      if (!found) return json(404, { error: "not_found" });
      if (!grant[2] && start === "end-fails") return json(503, { error: "temporarily_unavailable" });
      if (grant[2]) {
        if (found.ended !== null) link.connections = link.connections.filter((connection) => connection !== found);
        else found.new = false;
      } else {
        link.connections = link.connections.filter((connection) => connection !== found);
        if (link.deck?.connection === id) link.deck = null;
        inbox.ended(id);
      }
      return { status: 204, body: "", retryAfter: null };
    }
    if (path === `/v1/deck/${WEB_DECK_ID}` && listedDecks().length) {
      if (method === "DELETE") {
        link.deck = null;
        return { status: 204, body: "", retryAfter: null };
      }
      const [entry] = listedDecks();
      const sealed = await sealedDeck(link);
      if (method === "GET" && entry && sealed) return json(200, { ...entry, sealed: base64url(sealed) });
    }
    const planAnswer = await inbox.answer(method, path, link);
    if (planAnswer) return planAnswer;
    const approvalAnswer = approvals.answer(route, body, link, now());
    if (approvalAnswer) return approvalAnswer;
    switch (route) {
      case "POST /v1/link/code":
        return json(200, issue());
      case "PUT /v1/snapshot":
        link.uploaded = now();
        link.checked = now();
        return json(200, { uploaded: now(), ...listing() });
      case "POST /v1/snapshot/checked":
        link.checked = now();
        return json(200, { checked: now(), ...listing() });
      case "GET /v1/link":
        return json(200, { link_id: link.id, created: link.created, uploaded: link.uploaded, checked: link.checked, deleted_after: (link.checked ?? link.created) + 30 * DAY, ...listing() });
      // As the server: the pack is stored as sent, never opened; `text-off` is a server without text storage.
      case "PUT /v1/text":
        if (start === "text-off") return json(503, { error: "text_off" });
        link.text = { pack: body instanceof Uint8Array ? body : new Uint8Array(), at: now() };
        return json(200, { at: now() });
      case "DELETE /v1/text":
        if (start === "text-off") return json(503, { error: "text_off" });
        link.text = null;
        return { status: 204, body: "", retryAfter: null };
      case "DELETE /v1/link":
        link = null;
        return { status: 204, body: "", retryAfter: null };
      default:
        return json(404, { error: "not_found" });
    }
  };

  return {
    origin: CONNECTOR_ORIGIN,
    http,
    attest: {
      supported: () => start !== "unsupported",
      attest: async () => (start === "apple" ? { kind: "unavailable" } : { kind: "ok", keyId: "d2Vi", object: "d2Vi" }),
    },
    ...(start === "key-fails" || start === "work-fails" ? { proof: failingGate(GATED[start]) } : {}),
    ...sealing,
    ...(start === "seal-fails"
      ? { seal: { ...sealing.seal, crypto: { randomBytes: sealing.seal.crypto.randomBytes, aesGcmEncrypt: () => Promise.reject(new Error("AES-GCM failed")) } } }
      : {}),
  };
}
