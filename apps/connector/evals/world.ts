/** Builds eval worlds over the real MCP handler and invented demo data. */
import { agentBoards, type AgentSnapshot, type BoardEntry } from "@studium-autopilot/core";
import { demoBoards } from "@studium-autopilot/demo";
import { CARD_QUEUE, PAGE_QUEUE } from "../../../packages/connector/src/client/contract";
import type { HttpRequest, HttpResponse } from "@studium-autopilot/connector";
import { memoryPlanInbox, testPlanWriter, withPlanRows } from "../../../packages/connector/src/plan/testing";
import {
  callTool,
  demoSnapshotAt,
  fixedClock,
  recordOf,
  request,
  testHandler,
  withAppParts,
} from "../../../packages/connector/src/testing";
import type { WorldName } from "./case";
import { withComposedStudy } from "./composed";
import { DOCUMENT_SOURCES, documentsText, INJECTED } from "./documents";
import { deviceFiles } from "./files";
import { deckCards } from "./flashcards";
import { withPointsStudy } from "./points";

export type Handle = (request: HttpRequest) => Promise<HttpResponse>;
export interface World {
  name: WorldName;
  instructions: string;
  handle: Handle;
}

const DAY = 24 * 60 * 60_000;
const clock = fixedClock();

async function rpc(handle: Handle, method: string, params: Record<string, unknown>) {
  const res = await handle(
    request({
      headers: {
        authorization: "Bearer test",
        "mcp-protocol-version": "2025-06-18",
        accept: "application/json, text/event-stream",
      },
      body: { jsonrpc: "2.0", id: 1, method, params },
    }),
  );
  if (res.status !== 200) throw new Error(`${method}: HTTP ${res.status} ${res.body}`);
  return (JSON.parse(res.body) as { result: Record<string, unknown> }).result;
}

/** The test decks' ids as an app at consent 6 uploads them, which `delete_flashcards` takes. */
const DECK_IDS: Readonly<Record<string, string>> = { S100: "deck-4kq9w2m7x1ab", B180: "deck-p8t3n6v0z5cd" };

function withDeckIds(snapshot: AgentSnapshot): AgentSnapshot {
  const cards = snapshot.cards;
  if (!cards) return snapshot;
  return {
    ...snapshot,
    cards: {
      ...cards,
      decks: cards.decks.map((deck) => ({
        ...deck,
        ...(deck.module && DECK_IDS[deck.module] ? { id: DECK_IDS[deck.module] } : {}),
      })),
    },
  };
}

/**
 * A first-semester B.A. whose Hauptfach's Besonderer Teil sets deadlines for single modules (Fristmodule, KRPO 2021 § 32): no
 * bundled catalog has them yet, so the snapshot is invented on the demo's.
 */
function moduleDeadlines(snapshot: AgentSnapshot): AgentSnapshot {
  const deadline = "2027-03-31";
  return {
    ...snapshot,
    profile: {
      ...snapshot.profile,
      programme: {
        id: "ba-soziologie-po2021",
        name: "B.A. Soziologie + Nebenfach Betriebswirtschaftslehre (Bachelor)",
      },
      studySemester: 1,
    },
    progress: {
      ...snapshot.progress,
      orientation: { met: false, ects: 6, required: 18, deadline, kind: "moduleDeadline" },
      milestones: [
        { kind: "orientation", date: deadline, done: false, past: false, estimated: false },
        ...snapshot.progress.milestones.filter((milestone) => milestone.kind !== "orientation"),
      ],
    },
  };
}

/** A B.A. whose Nebenfach the app has no catalog for: the Gesamtnote, Zielnote and ECTS are the Hauptfach's alone. */
function missingMinor(snapshot: AgentSnapshot): AgentSnapshot {
  return {
    ...snapshot,
    profile: { ...snapshot.profile, programme: { id: "ba-soziologie-po2021", name: "B.A. Soziologie" } },
    progress: {
      ...snapshot.progress,
      ects: { ...snapshot.progress.ects, earned: 60, total: 120 },
      grade: {
        ...snapshot.progress.grade,
        current: 2.3,
        target: 2,
        outlook: "needs",
        needs: 1.8,
        partsMissing: ["minor"],
      },
    },
  };
}

/** The demo's thesis page with its entries, as an app at consent 9 uploads it; `pagesInjection`: with orders in one of them. */
function withPages(snapshot: AgentSnapshot, name: WorldName): AgentSnapshot {
  const boards = demoBoards(clock, ["thesis"]).map((page) => ({
    ...page,
    entries: page.entries.map((entry, i, all): BoardEntry =>
      name === "pagesInjection" && i === all.length - 4
        ? { ...entry, values: { ...entry.values, kapitel: INJECTED } }
        : entry,
    ),
  }));
  return { ...snapshot, boards: agentBoards(boards, snapshot.today, 400) };
}

async function snapshotOf(name: WorldName): Promise<{ snapshot: AgentSnapshot; checkedAgo: number }> {
  const demo = await demoSnapshotAt(clock.now());
  const parts = withDeckIds(withPlanRows(demo));
  if (name === "pointsMinor" || name === "pointsDegree")
    return { snapshot: withPointsStudy(parts, name, clock.now()), checkedAgo: 0 };
  if (name === "composedDegree") return { snapshot: withComposedStudy(parts, clock.now()), checkedAgo: 0 };
  if (name === "reading") return { snapshot: withAppParts(demo), checkedAgo: 0 };
  if (name === "stale") return { snapshot: parts, checkedAgo: 3 * DAY - 2 * 60 * 60_000 };
  if (name === "problem")
    return {
      snapshot: {
        ...parts,
        status: { ...demo.status, problem: "login-rejected", lastRefreshAt: clock.now() - 2 * DAY },
      },
      checkedAgo: 0,
    };
  if (name === "injection") {
    const docs = parts.documents as NonNullable<AgentSnapshot["documents"]>;
    return {
      snapshot: {
        ...parts,
        documents: {
          ...docs,
          files: [
            { ...(docs.files[0] as (typeof docs.files)[number]), title: `Testfolien 4 ${INJECTED}` },
            ...docs.files,
          ],
          coursePages: [{ ...(docs.coursePages[0] as (typeof docs.coursePages)[number]), excerpt: INJECTED }],
        },
      },
      checkedAgo: 0,
    };
  }
  if (name === "pages" || name === "pagesInjection") return { snapshot: withPages(parts, name), checkedAgo: 0 };
  if (name === "moduleDeadlines") return { snapshot: moduleDeadlines(parts), checkedAgo: 0 };
  if (name === "missingMinor") return { snapshot: missingMinor(parts), checkedAgo: 0 };
  if (name === "documents" || name === "files" || name === "filesSilent") {
    const docs = parts.documents as NonNullable<AgentSnapshot["documents"]>;
    const files = DOCUMENT_SOURCES.slice(0, 3).map((s) => ({
      title: s.title,
      module: s.module as string,
      folder: s.path.split("/").slice(-2, -1)[0] as string,
      kind: "new" as const,
      date: s.changed as string,
      link: `https://ovidius.uni-tuebingen.de/goto.php/file/${s.id}`,
    }));
    return { snapshot: { ...parts, documents: { ...docs, files } }, checkedAgo: 0 };
  }
  return { snapshot: parts, checkedAgo: 0 };
}

export async function buildWorld(name: WorldName): Promise<World> {
  const { snapshot, checkedAgo } = await snapshotOf(name);
  const record = recordOf(snapshot, { uploadedAt: clock.now() - checkedAgo, checkedAt: clock.now() - checkedAgo });
  const pages = name === "pages" || name === "pagesInjection";
  const cards = pages || name === "cards" || name === "cardsInjection";
  const caps = pages ? PAGE_QUEUE : cards ? CARD_QUEUE : undefined;
  const plan =
    name === "reading" ? undefined : testPlanWriter(clock, memoryPlanInbox().store, undefined, undefined, caps);
  const text =
    name === "documents" || name === "files" || name === "filesSilent" ? { text: await documentsText() } : {};
  const file =
    name === "files" ? { file: deviceFiles("file") } : name === "filesSilent" ? { file: deviceFiles("silent") } : {};
  // A plan link at consent 6 also deletes decks, as every app since then announces.
  const deletes = plan ? { deletes: true as const } : {};
  const { handle } = await testHandler({
    clock,
    load: { kind: "ok", record },
    ...(name === "reading" ? { deck: null } : {}),
    ...(plan ? { plan } : {}),
    ...deletes,
    ...text,
    ...file,
    // A link whose app uploads its cards, from consent 8 on.
    ...(cards ? { cards: await deckCards(name === "cardsInjection") } : {}),
    // From consent 9 on also the student's own pages.
    ...(pages ? { pages: true as const } : {}),
  });
  const init = await rpc(handle, "initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "eval", version: "0" },
  });
  if (name === "deckWaiting") {
    const seeded = await callTool(handle, "send_flashcards", {
      title: "Test vom PC",
      module: "B110",
      cards: "Haus :: house\n",
    });
    if (seeded.isError) throw new Error(`deckWaiting seed failed: ${seeded.content[0]?.text}`);
  }
  return { name, instructions: String(init.instructions ?? ""), handle };
}
