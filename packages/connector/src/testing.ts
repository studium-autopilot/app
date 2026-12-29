/**
 * Test support, imported only by tests: the demo student's snapshot on a fixed Monday, invented app parts for the tools that
 * format them, an in-process MCP handler over it with the token "test" and an inbox in memory, the Node web platform, and fetch
 * for SDK clients that calls the handler directly. Not part of the API.
 */
import { berlinToUtc, type AgentSnapshot, type Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createSession, type Throttle } from "@studium-autopilot/uni";
import angebote from "@studium-autopilot/demo/data/central-v1/angebote.json?raw";
import quellen from "@studium-autopilot/demo/data/central-v1/quellen.json?raw";
import semester from "@studium-autopilot/demo/data/central-v1/semester.json?raw";
import termine from "@studium-autopilot/demo/data/central-v1/termine.json?raw";
import veranstaltungen from "@studium-autopilot/demo/data/central-v1/veranstaltungen.json?raw";
import type { Platform } from "./crypto";
import { demoAgentSnapshot, type DemoCentralFiles } from "./demo/demoSnapshot";
import type { HttpRequest, HttpResponse } from "./http";
import { createMcpHandler, type LogEntry } from "./mcp/server";
import { createMensaSource, type MensaSource } from "./mensa";
import { centralFromFiles } from "./open/central";
import { deckSender } from "./inbox/deckStore";
import { queuedDecks } from "./inbox/queuedDecks";
import type { FileAccess } from "./file/fileAccess";
import type {
  CardsLoad,
  DeckCheck,
  DeckRecord,
  DeckSender,
  InboxStore,
  PlanWriter,
  SnapshotLoad,
  SnapshotRecord,
  TextLoad,
} from "./store";
import { PERSONAL } from "./tools/registry";
import { webPlatform, type WebGlobals } from "./webPlatform";

export const DEMO_CENTRAL: DemoCentralFiles = {
  "termine.json": JSON.parse(termine),
  "veranstaltungen.json": JSON.parse(veranstaltungen),
  "semester.json": JSON.parse(semester),
  "angebote.json": JSON.parse(angebote),
  "quellen.json": JSON.parse(quellen),
};

/** Monday 16 November 2026, 14:02 in Berlin: a lecture week, the demo's changes in it. */
export const MONDAY_MS = berlinToUtc("2026-11-16", 14 * 60 + 2);
export const fixedClock = (ms = MONDAY_MS): Clock => ({ now: () => ms });

const snapshots = new Map<number, Promise<AgentSnapshot>>();
/** The demo snapshot at `ms`, built once per instant. */
export function demoSnapshotAt(ms = MONDAY_MS): Promise<AgentSnapshot> {
  const cached = snapshots.get(ms) ?? demoAgentSnapshot(fixedClock(ms), DEMO_CENTRAL);
  snapshots.set(ms, cached);
  return cached;
}

const ILIAS = "https://ovidius.uni-tuebingen.de/goto.php";

/**
 * Invented study plan, flashcards and documents in the contract's shape, for tests of how the tools write them: the demo
 * snapshot leaves these out (only the device builds them), and none of this is what the demo app shows.
 */
export const TEST_APP_PARTS: Pick<AgentSnapshot, "plan" | "cards" | "documents"> = {
  plan: {
    today: {
      date: "2026-11-16",
      minutes: 120,
      picks: [
        { kind: "chapter", module: "S100", title: "Testkapitel 3", pages: "S. 1–18", minutes: 45 },
        { kind: "todo", module: "B180", title: "Testaufgabe", minutes: 30 },
      ],
    },
    modules: [
      {
        code: "S100",
        chapters: 8,
        understood: 2,
        thisWeek: 1,
        status: "on_track",
        next: ["Testkapitel 3", "Testkapitel 4"],
      },
      { code: "B180", chapters: 4, understood: 1, thisWeek: 2, status: "behind", next: ["Testkapitel II"] },
    ],
  },
  cards: {
    due: { new: 3, review: 2, learning: 1 },
    decks: [
      { name: "Testdeck S100", module: "S100", due: 4 },
      { name: "Testdeck B180", module: "B180", due: 2 },
    ],
  },
  documents: {
    files: [
      {
        title: "Testfolien 3",
        module: "B180",
        folder: "Vorlesung",
        kind: "new_version",
        changedPages: [
          [2, 3],
          [7, 7],
        ],
        date: "2026-11-16",
        link: `${ILIAS}/file/1`,
      },
      {
        title: "Testblatt 1",
        module: "S100",
        folder: "Übung",
        kind: "new",
        date: "2026-11-12",
        link: `${ILIAS}/file/2`,
      },
      {
        title: "Testblatt 0",
        module: "B180",
        folder: "Übung",
        kind: "new",
        date: "2026-11-05",
        link: `${ILIAS}/file/3`,
      },
    ],
    items: [{ kind: "webr", title: "Testlink", module: "S100", date: "2026-11-16", link: `${ILIAS}/webr/4` }],
    coursePages: [
      {
        course: "S100 Testkurs",
        module: "S100",
        excerpt: "Testtext der Kursseite.",
        date: "2026-11-15",
        link: `${ILIAS}/crs/5`,
      },
    ],
  },
};

/** `snapshot` with the invented app parts in place of the ones it left out. */
export function withAppParts(snapshot: AgentSnapshot): AgentSnapshot {
  const { omitted: _omitted, ...rest } = snapshot;
  return { ...rest, ...TEST_APP_PARTS };
}

export const recordOf = (snapshot: AgentSnapshot, overrides: Partial<SnapshotRecord> = {}): SnapshotRecord => ({
  snapshot,
  uploadedAt: snapshot.builtAt,
  checkedAt: snapshot.builtAt,
  ...overrides,
});

const noThrottle: Throttle = { acquire: async () => () => undefined };

export const nodePlatform = (): Platform => webPlatform(globalThis as unknown as WebGlobals);

/** The link key, link and grant of the test handler's token. */
export const TEST_KEY = new Uint8Array(32).fill(3);
export const TEST_LINK = "test-link-0123456789ab";
export const TEST_GRANT = "grant-1";

/**
 * An inbox in memory that keeps the store's rules (one deck per link, only its grant replaces it, `perDay` sends a day); there are
 * no acknowledgements here, so it lists every deck. `calls` counts what was asked of it; `live` ends the grant.
 */
export function memoryInbox() {
  const decks = new Map<string, DeckRecord & DeckCheck>();
  const days = new Map<string, { day: string; sent: number }>();
  const calls = { state: 0, put: 0 };
  const grant = { live: true };
  const sentOn = (linkId: string, day: string) => (days.get(linkId)?.day === day ? (days.get(linkId)?.sent ?? 0) : 0);
  const entry = ({ id, grantId, sentAt, expiresAt }: DeckRecord) => ({ id, grantId, sentAt, expiresAt });
  const store: InboxStore = {
    async state(linkId, _grantId, day) {
      calls.state++;
      const deck = decks.get(linkId);
      // As D1 gives it: the entry and its check, never the blob.
      const waiting = deck === undefined ? null : { ...entry(deck), digest: deck.digest, title: deck.title };
      return { waiting, sentToday: sentOn(linkId, day), grantLive: grant.live };
    },
    async put(deck, rules) {
      calls.put++;
      const waiting = decks.get(deck.linkId);
      const free =
        !waiting ||
        waiting.expiresAt <= rules.now ||
        (waiting.grantId === deck.grantId && waiting.id === rules.replaces);
      if (!grant.live || !free || sentOn(deck.linkId, rules.day) >= rules.perDay) return false;
      decks.set(deck.linkId, deck);
      days.set(deck.linkId, { day: rules.day, sent: sentOn(deck.linkId, rules.day) + 1 });
      return true;
    },
    listed: async (linkId, now) =>
      [decks.get(linkId)]
        .filter((deck): deck is DeckRecord & DeckCheck => deck !== undefined && deck.expiresAt > now)
        .map(entry),
    served: async (id, linkId, now) =>
      [decks.get(linkId)].find((deck) => deck?.id === id && deck.expiresAt > now) ?? null,
    async remove(id, linkId) {
      return decks.get(linkId)?.id === id && decks.delete(linkId);
    },
    async deleteExpired(now) {
      const expired = [...decks].filter(([, deck]) => deck.expiresAt <= now);
      for (const [linkId] of expired) decks.delete(linkId);
      return expired.length;
    },
  };
  return { store, decks, calls, grant };
}

/** The real sender over `inbox` (a fresh one by default), for the test handler's link and grant. */
export const testDeckSender = (clock: Clock, inbox: InboxStore = memoryInbox().store, grantId = TEST_GRANT) =>
  deckSender({ inbox, platform: nodePlatform(), clock, key: TEST_KEY, linkId: TEST_LINK, grantId });

/**
 * The handler over `load` (the demo student by default) with the bearer token "test", whose deck sender is `deck` (an inbox in
 * memory by default; null: none, as the dev token) and whose plan inbox is `plan` (none by default, as a link whose app doesn't
 * apply Lernplan changes). `text`, `cards` and `file`: its text pack, card pack and file access (none by default); with cards the
 * plan inbox takes new decks too, as `access.ts` wires it. `logs` collects what it logs. `mensa` replaces the demo's
 * Studierendenwerk.
 */
export async function testHandler(
  options: {
    load?: SnapshotLoad;
    clock?: Clock;
    mensa?: MensaSource;
    deck?: DeckSender | null;
    plan?: PlanWriter;
    deletes?: true;
    text?: () => Promise<TextLoad>;
    cards?: () => Promise<CardsLoad>;
    pages?: true;
    file?: FileAccess;
  } = {},
) {
  const { load: _load, clock: _clock, deck: _deck, mensa: _mensa, ...given } = options;
  const clock = options.clock ?? fixedClock();
  const load = options.load ?? { kind: "ok", record: recordOf(await demoSnapshotAt(clock.now())) };
  const queued = options.cards && options.plan && queuedDecks(options.plan);
  const deck = queued ?? (options.deck === undefined ? testDeckSender(clock) : options.deck);
  const logs: LogEntry[] = [];
  const mensaSession = createSession({
    service: "mensa",
    transport: createDemoTransport({ clock }),
    throttle: noThrottle,
    userAgent: "test",
  });
  const handle = createMcpHandler({
    ...PERSONAL,
    auth: {
      authenticate: async (token) =>
        token === "test"
          ? {
              grantId: TEST_GRANT,
              snapshot: async () => load,
              ...(deck ? { deck } : {}),
              ...given,
            }
          : null,
    },
    mensa: options.mensa ?? createMensaSource({ session: mensaSession, clock }),
    central: centralFromFiles(DEMO_CENTRAL, clock),
    clock,
    version: "0.0.0-test",
    log: (entry) => logs.push(entry),
  });
  return { handle, logs, clock };
}

export function request(init: {
  method?: string;
  url?: string;
  headers?: Record<string, string>;
  body?: unknown;
}): HttpRequest {
  const headers = new Map(Object.entries(init.headers ?? {}).map(([key, value]) => [key.toLowerCase(), value]));
  return {
    method: init.method ?? "POST",
    url: init.url ?? "http://localhost:8787/mcp",
    header: (name) => headers.get(name.toLowerCase()) ?? null,
    body: typeof init.body === "string" ? init.body : init.body === undefined ? "" : JSON.stringify(init.body),
  };
}

interface WebFetch {
  Request: new (
    input: unknown,
    init?: unknown,
  ) => { method: string; url: string; headers: { get(name: string): string | null }; text(): Promise<string> };
  Response: new (body: string | null, init: { status: number; headers: Readonly<Record<string, string>> }) => unknown;
}
const web = globalThis as unknown as WebFetch;

/** `fetch` for an SDK client, answered by `handle` in process. */
export function fetchVia(handle: (request: HttpRequest) => Promise<HttpResponse>) {
  return async (input: unknown, init?: unknown): Promise<never> => {
    const incoming = new web.Request(input, init);
    const answer = await handle({
      method: incoming.method,
      url: incoming.url,
      header: (name) => incoming.headers.get(name),
      body: incoming.method === "GET" || incoming.method === "HEAD" ? "" : await incoming.text(),
    });
    return new web.Response(answer.status === 202 || answer.status === 405 ? null : bodyText(answer), {
      status: answer.status,
      headers: answer.headers,
    }) as never;
  };
}

/** The body as text, joined when it was written in parts (an answer that carries a file). */
export const bodyText = (response: HttpResponse): string =>
  response.parts
    ? response.parts.map((part) => (typeof part === "string" ? part : new TextDecoder().decode(part))).join("")
    : response.body;

export interface ToolCall {
  content: { type: string; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

/** One `tools/call` the legacy way (a 2025-06-18 client after `initialize`), answered in process. */
export async function callTool(
  handle: (request: HttpRequest) => Promise<HttpResponse>,
  name: string,
  args?: unknown,
): Promise<ToolCall> {
  const response = await handle(
    request({
      headers: {
        authorization: "Bearer test",
        "mcp-protocol-version": "2025-06-18",
        accept: "application/json, text/event-stream",
      },
      body: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, ...(args === undefined ? {} : { arguments: args }) },
      },
    }),
  );
  if (response.status !== 200) throw new Error(`tools/call ${name}: HTTP ${response.status} ${response.body}`);
  return (JSON.parse(bodyText(response)) as { result: ToolCall }).result;
}

/** The `error` of a failed call. */
export function errorOf(result: ToolCall): { code: string; message: string; hint: string } {
  if (!result.isError) throw new Error(`expected an error, got ${result.content[0]?.text}`);
  return (JSON.parse(result.content[0]?.text ?? "{}") as { error: { code: string; message: string; hint: string } })
    .error;
}
