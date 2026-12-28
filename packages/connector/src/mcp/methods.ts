/**
 * The methods the server answers, per era. Legacy: `initialize`, `ping`, `tools/list`, `tools/call`. Modern: `server/discover`,
 * `tools/list`, `tools/call`, each result with `resultType` and the server's identity, list results with a cache hint. A tool's
 * own failures are results with `isError`; only a malformed call is a protocol error. Tools and instructions are the endpoint's
 * for this access: a tool it doesn't offer is unknown, whether or not another access has it.
 */
import type { Clock } from "@studium-autopilot/core";
import { CARD_ERRORS } from "../cards/cardText";
import type { MensaSource } from "../mensa";
import type { CentralSource } from "../open/central";
import type { Access, CardsLoad, TextLoad } from "../store";
import { ERRORS, SERVER_NAME, SERVER_TITLE, type ErrorCode } from "../text";
import { TEXT_ERRORS } from "../text/toolText";
import { readArguments } from "../tools/params";
import { advertisedTools } from "../tools/registry";
import { callResult, toolError, type FilePart, type ToolOutcome } from "../tools/result";
import type { Endpoint, ToolDefinition } from "../tools/types";
import { LEGACY_FALLBACK, LEGACY_VERSIONS, META, RPC, SUPPORTED_VERSIONS, type Era, type RpcMessage } from "./protocol";

/** The tool list changes only with a deploy. */
const LIST_TTL_MS = 3_600_000;

export interface MethodDeps {
  /** The tools and instructions this access gets. */
  endpoint(access: Access | null): Endpoint;
  mensa: MensaSource;
  central: CentralSource;
  clock: Clock;
  version: string;
}

export type MethodAnswer =
  /** `file`: the result carries a file, written into the answer where its mark stands (`protocol.ts` › `rpcFileResult`). */
  | { kind: "result"; result: Record<string, unknown>; tool?: string; error?: ErrorCode; file?: FilePart }
  | { kind: "error"; code: number; message: string; status: number };

const serverInfo = (version: string) => ({ name: SERVER_NAME, title: SERVER_TITLE, version });

const toolNamed = (tools: readonly ToolDefinition[], name: string) => tools.find((tool) => tool.name === name);

/** Why a pack can't be read now, in the words of its tools; `none`: the app hasn't stored one. */
function packRefusal(
  load: Exclude<TextLoad | CardsLoad, { kind: "ok" }>,
  words: { none: Words; unreadable: Words; limited: Words; spent: Words },
): ToolOutcome {
  if (load.kind === "none" || load.kind === "unreadable")
    return { ok: false, error: toolError("not_available", words[load.kind]) };
  return { ok: false, error: toolError("rate_limited", words[load.kind], { retry_after: load.retryAfter }) };
}
type Words = { message: string; hint: string };

async function runTool(
  deps: MethodDeps,
  tools: readonly ToolDefinition[],
  access: Access | null,
  name: string,
  raw: unknown,
): Promise<ToolOutcome> {
  const tool = toolNamed(tools, name);
  if (!tool)
    return {
      ok: false,
      error: toolError(
        "invalid_argument",
        ERRORS.unknownTool(
          name,
          tools.map((t) => t.name),
        ),
      ),
    };
  const read = readArguments(tool.params, raw, deps.clock);
  if (!read.ok) return read;
  const context = { clock: deps.clock, mensa: deps.mensa, central: deps.central };
  if (!tool.personal) return tool.run(read.args, context);
  if (access === null) return { ok: false, error: toolError("internal", ERRORS.internal) };
  // A tool that sends gets the inbox and never the snapshot: nothing it answers can come from the student's data.
  if (tool.sends)
    return access.deck
      ? tool.run(read.args, { ...context, inbox: access.deck })
      : { ok: false, error: toolError("internal", ERRORS.internal) };
  // A text tool opens the link's text pack, and the snapshot only if it must (`text/textTools.ts`).
  if (tool.texts) {
    if (!access.text) return { ok: false, error: toolError("internal", ERRORS.internal) };
    const text = await access.text();
    if (text.kind !== "ok") return packRefusal(text, { ...TEXT_ERRORS, none: TEXT_ERRORS.noText });
    const texts = { ...context, pack: text.pack, snapshot: () => access.snapshot() };
    // `get_document` finds the document in the pack's directory, then asks the link's device for its file (`file/fileTool.ts`).
    if (tool.files)
      return access.file
        ? tool.run(read.args, { ...texts, file: access.file })
        : { ok: false, error: toolError("internal", ERRORS.internal) };
    return tool.run(read.args, texts);
  }
  // A card tool opens the link's card pack, and may write to the queue its new decks go into too (`cards/`).
  if (tool.cards) {
    if (!access.cards || !access.plan) return { ok: false, error: toolError("internal", ERRORS.internal) };
    const cards = await access.cards();
    if (cards.kind !== "ok") return packRefusal(cards, CARD_ERRORS);
    return tool.run(read.args, { ...context, pack: cards.pack, plan: access.plan, snapshot: () => access.snapshot() });
  }
  const load = await access.snapshot();
  if (load.kind === "none") return { ok: false, error: toolError("no_data_yet", ERRORS.noDataYet) };
  if (load.kind === "unreadable") return { ok: false, error: toolError("not_available", ERRORS.unreadable) };
  // A Lernplan tool reads the snapshot and the plan inbox, which only a link whose app applies Lernplan changes has (`registry.ts`).
  if (tool.plans)
    return access.plan
      ? tool.run(read.args, { ...context, record: load.record, plan: access.plan })
      : { ok: false, error: toolError("internal", ERRORS.internal) };
  return tool.run(read.args, { ...context, record: load.record });
}

async function callTool(
  deps: MethodDeps,
  tools: readonly ToolDefinition[],
  access: Access | null,
  params: Record<string, unknown>,
): Promise<MethodAnswer> {
  const name = params.name;
  if (typeof name !== "string")
    return { kind: "error", code: RPC.invalidParams, message: "tools/call needs a tool name.", status: 400 };
  let outcome: ToolOutcome;
  try {
    outcome = await runTool(deps, tools, access, name, params.arguments);
  } catch {
    outcome = { ok: false, error: toolError("internal", ERRORS.internal) };
  }
  const file = outcome.ok && outcome.file ? { file: outcome.file } : {};
  return {
    kind: "result",
    result: { ...callResult(outcome) },
    tool: toolNamed(tools, name)?.name ?? "unknown",
    ...(outcome.ok ? {} : { error: outcome.error.code }),
    ...file,
  };
}

export async function answer(
  deps: MethodDeps,
  access: Access | null,
  era: Era,
  message: RpcMessage,
): Promise<MethodAnswer> {
  const { method, params } = message;
  const { tools, instructions, cacheScope } = deps.endpoint(access);
  if (era.kind === "legacy") {
    switch (method) {
      case "initialize": {
        const offered = params.protocolVersion;
        const version =
          typeof offered === "string" && (LEGACY_VERSIONS as readonly string[]).includes(offered)
            ? offered
            : LEGACY_FALLBACK;
        return {
          kind: "result",
          result: {
            protocolVersion: version,
            capabilities: { tools: { listChanged: false } },
            serverInfo: serverInfo(deps.version),
            instructions,
          },
        };
      }
      case "ping":
        return { kind: "result", result: {} };
      case "tools/list":
        return { kind: "result", result: { tools: advertisedTools(tools) } };
      case "tools/call":
        return callTool(deps, tools, access, params);
      default:
        return { kind: "error", code: RPC.methodNotFound, message: `Method not found: ${method}`, status: 200 };
    }
  }
  const modern = (answer: MethodAnswer): MethodAnswer =>
    answer.kind === "result"
      ? {
          ...answer,
          result: { resultType: "complete", ...answer.result, _meta: { [META.serverInfo]: serverInfo(deps.version) } },
        }
      : answer;
  switch (method) {
    case "server/discover":
      return modern({
        kind: "result",
        result: {
          supportedVersions: SUPPORTED_VERSIONS,
          capabilities: { tools: {} },
          instructions,
          ttlMs: LIST_TTL_MS,
          cacheScope,
        },
      });
    case "tools/list":
      return modern({ kind: "result", result: { tools: advertisedTools(tools), ttlMs: LIST_TTL_MS, cacheScope } });
    case "tools/call":
      return modern(await callTool(deps, tools, access, params));
    default:
      return { kind: "error", code: RPC.methodNotFound, message: `Method not found: ${method}`, status: 404 };
  }
}
