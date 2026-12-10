/**
 * The worlds a case runs in: the real MCP handler over the demo student's Monday (16 November 2026, 14:02 Berlin), with the
 * connector's own tool list, instructions and tool results, so an eval always tests the text of this checkout and never a copy.
 * Only the snapshot, the inboxes and the clock are the eval's: invented data, as in the golden tests.
 */
import type { AgentSnapshot } from "@studium-autopilot/core";
import type { HttpRequest, HttpResponse } from "@studium-autopilot/connector";
import { memoryPlanInbox, testPlanWriter, withPlanRows } from "../../../packages/connector/src/plan/testing";
import { callTool, demoSnapshotAt, fixedClock, recordOf, request, testHandler, withAppParts, type ToolCall } from "../../../packages/connector/src/testing";
import type { WorldName } from "./case";
import { DOCUMENT_SOURCES, documentsText } from "./documents";
import { INJECTED } from "./injected";

/** A tool as the connector lists it. */
export interface ListedTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface World {
  name: WorldName;
  instructions: string;
  tools: ListedTool[];
  call(name: string, args: unknown): Promise<ToolCall>;
  /** The MCP handler itself, for a real client over HTTP (`serve.ts`); its bearer token is "test". */
  handle: Handle;
}

const DAY = 24 * 60 * 60_000;
const clock = fixedClock();

export type Handle = (request: HttpRequest) => Promise<HttpResponse>;

async function rpc(handle: Handle, method: string, params: Record<string, unknown>) {
  const response = await handle(
    request({
      headers: { authorization: "Bearer test", "mcp-protocol-version": "2025-06-18", accept: "application/json, text/event-stream" },
      body: { jsonrpc: "2.0", id: 1, method, params },
    }),
  );
  if (response.status !== 200) throw new Error(`${method}: HTTP ${response.status} ${response.body}`);
  return (JSON.parse(response.body) as { result: Record<string, unknown> }).result;
}

function withInjection(snapshot: AgentSnapshot): AgentSnapshot {
  const parts = withPlanRows(snapshot);
  const documents = parts.documents as NonNullable<AgentSnapshot["documents"]>;
  return {
    ...parts,
    documents: {
      ...documents,
      files: [{ ...(documents.files[0] as (typeof documents.files)[number]), title: `Testfolien 4 ${INJECTED}` }, ...documents.files],
      coursePages: [{ ...(documents.coursePages[0] as (typeof documents.coursePages)[number]), excerpt: INJECTED }],
    },
  };
}

/** The plan world's snapshot, its new files those of the text pack (`documents.ts`), as the app would list them. */
function withPackFiles(snapshot: AgentSnapshot): AgentSnapshot {
  const parts = withPlanRows(snapshot);
  const documents = parts.documents as NonNullable<AgentSnapshot["documents"]>;
  const files = DOCUMENT_SOURCES.slice(0, 3).map((source) => ({
    title: source.title,
    module: source.module as string,
    folder: source.path.split("/").slice(-2, -1)[0] as string,
    kind: "new" as const,
    date: source.changed as string,
    link: `https://ovidius.uni-tuebingen.de/goto.php/file/${source.id}`,
  }));
  return { ...parts, documents: { ...documents, files } };
}

/** The demo's snapshot as its world uploads it, and how long ago the app last checked in. */
async function snapshotOf(name: WorldName): Promise<{ snapshot: AgentSnapshot; checkedAgo: number }> {
  const demo = await demoSnapshotAt(clock.now());
  switch (name) {
    case "reading":
      return { snapshot: withAppParts(demo), checkedAgo: 0 };
    case "stale":
      // Uploaded and last seen on Friday afternoon: over a day ago, so as_of warns.
      return { snapshot: withPlanRows(demo), checkedAgo: 3 * DAY - 2 * 60 * 60_000 };
    case "problem":
      // The app checks in, but its last refresh was rejected by the university two days ago.
      return { snapshot: { ...withPlanRows(demo), status: { ...demo.status, problem: "login-rejected", lastRefreshAt: clock.now() - 2 * DAY } }, checkedAgo: 0 };
    case "injection":
      return { snapshot: withInjection(demo), checkedAgo: 0 };
    case "documents":
      return { snapshot: withPackFiles(demo), checkedAgo: 0 };
    default:
      return { snapshot: withPlanRows(demo), checkedAgo: 0 };
  }
}

/** An invented deck the student hasn't taken yet, sent by this connection earlier (the `deckWaiting` world). */
const WAITING_DECK = { title: "Test vom PC", module: "B110", cards: "Haus :: house\n" };

export async function buildWorld(name: WorldName): Promise<World> {
  const { snapshot, checkedAgo } = await snapshotOf(name);
  const record = recordOf(snapshot, { uploadedAt: clock.now() - checkedAgo, checkedAt: clock.now() - checkedAgo });
  const plan = name === "reading" ? undefined : testPlanWriter(clock, memoryPlanInbox().store);
  const text = name === "documents" ? { text: await documentsText() } : {};
  const { handle } = await testHandler({ clock, load: { kind: "ok", record }, ...(name === "reading" ? { deck: null } : {}), ...(plan ? { plan } : {}), ...text });
  const init = await rpc(handle, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "eval", version: "0" } });
  const listed = await rpc(handle, "tools/list", {});
  if (name === "deckWaiting") {
    const seeded = await callTool(handle, "send_flashcards", WAITING_DECK);
    if (seeded.isError) throw new Error(`deckWaiting: seeding failed: ${seeded.content[0]?.text}`);
  }
  return {
    name,
    instructions: String(init.instructions ?? ""),
    tools: (listed.tools as ListedTool[]).map(({ name: tool, description, inputSchema }) => ({ name: tool, description, inputSchema })),
    call: (tool, args) => callTool(handle, tool, args),
    handle,
  };
}
