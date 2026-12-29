/**
 * `save_page` and `add_page_entries`: an assistant describes a page of the student's own, changes one, or records entries on one, each
 * as one change for the app to apply (`boardChange.ts`). A page is read whole before anything is stored, with every problem named at
 * once, and against the page the student has: a layout that would no longer show what they recorded is refused until they agreed.
 */
import {
  berlinToday,
  isPageOf,
  lostFields,
  MAX_BOARDS,
  readBoard,
  readNewEntries,
  type AgentBoard,
  type Board,
  type NewEntry,
} from "@studium-autopilot/core";
import { instant } from "../format";
import { PLAN_WRITES_PER_DAY } from "../plan/planStore";
import { PLAN_ERRORS } from "../plan/planText";
import { agentName, cleanJson } from "../sanitize";
import type { PlanWrite } from "../store";
import { ERRORS } from "../text";
import type { Arguments } from "../tools/params";
import { size, toolError, type Json, type ToolOutcome } from "../tools/result";
import { compact, I, O, output, S } from "../tools/rows";
import type { PlanContext, ToolDefinition } from "../tools/types";
import { MAX_BOARD_BYTES, PAGE_ERRORS, PAGE_FIELD_TEXT, PAGE_NEXT, PAGE_TOOL_TEXT } from "./boardText";
import { listedPages } from "./readTool";

/** The JSON of the entries of one call; `MAX_NEW_ENTRIES` with six fields each stay under it. */
const MAX_ENTRIES_BYTES = 24_000;
/** What an agent sends may be written longer than the page read from it (spaces are no part of it, unknown fields are named). */
const MAX_SENT_BYTES = 2 * MAX_BOARD_BYTES;

type Refusal = Extract<ToolOutcome, { ok: false }>;
const refuse = (...args: Parameters<typeof toolError>): Refusal => ({ ok: false, error: toolError(...args) });
const invalid = (text: { message: string; hint: string }) => refuse("invalid_argument", text);

function answer(written: PlanWrite, body: Json, next: string): ToolOutcome {
  switch (written.kind) {
    case "queued":
    case "unchanged":
      return {
        ok: true,
        value: cleanJson({
          status: written.kind,
          ...body,
          waiting: written.waiting,
          expires: instant(written.expiresAt),
          next,
        }),
      };
    case "full":
      return refuse("changes_waiting", PLAN_ERRORS.changesWaiting(written.waiting));
    case "limited":
      return refuse("rate_limited", PLAN_ERRORS.plansToday(PLAN_WRITES_PER_DAY, written.retryAfter), {
        retry_after: written.retryAfter,
      });
    case "busy":
      return refuse("rate_limited", PLAN_ERRORS.planBusy, { retry_after: 1 });
    case "tooLarge":
      return invalid(PAGE_ERRORS.tooLarge(written.bytes, written.max));
    case "ended":
      return refuse("not_available", ERRORS.connectionEnded);
  }
}

/** The page as sent, in the colour it has where the agent named none: leaving it out isn't a wish for another. */
function sentPage(
  raw: unknown,
  boards: readonly AgentBoard[],
): Refusal | { ok: true; board: Board; held?: AgentBoard } {
  const { id, color } = raw as { id?: unknown; color?: unknown };
  const held = boards.find(({ layout }) => layout.id === id);
  const read = readBoard(held && color === undefined ? { ...(raw as object), color: held.layout.color } : raw);
  if (read.kind !== "ok") return invalid(PAGE_ERRORS.badPage(read.problems));
  const bytes = size({ ...read.board });
  if (bytes > MAX_BOARD_BYTES) return invalid(PAGE_ERRORS.tooLarge(bytes, MAX_BOARD_BYTES));
  return { ok: true, board: read.board, ...(held ? { held } : {}) };
}

/** Why the new layout can't take the place of the one held, or null when it may. */
function replaces(held: AgentBoard, board: Board, agreed: boolean): Refusal | null {
  const ticked = held.ticked ?? [];
  if (agreed || (held.entries === 0 && ticked.length === 0)) return null;
  const title = agentName(held.layout.title);
  const before = readBoard(held.layout);
  if (before.kind !== "ok") return refuse("not_available", PAGE_ERRORS.unreadable(title));
  const lost = lostFields(before.board, board, ticked);
  return lost.length ? refuse("loses_entries", PAGE_ERRORS.loses(title, lost)) : null;
}

function sentEntries(
  args: Arguments,
  board: Board,
  clock: PlanContext["clock"],
): Refusal | { ok: true; entries: NewEntry[] } {
  const raw = args.json("entries");
  if (raw === undefined || (Array.isArray(raw) && raw.length === 0)) return { ok: true, entries: [] };
  const read = readNewEntries(raw, board, berlinToday(clock));
  return read.kind === "ok" ? { ok: true, entries: read.entries } : invalid(PAGE_ERRORS.badEntries(read.problems));
}

const named = ({ id, title }: Board): Json => ({ id, title });

export const savePage: ToolDefinition = {
  name: "save_page",
  ...PAGE_TOOL_TEXT.save_page,
  personal: true,
  plans: true,
  // It replaces a layout, so clients may ask first; the same call again writes nothing (`unchanged`).
  hints: { readOnly: false, destructive: true, idempotent: true },
  params: {
    page: { kind: "json", of: "object", maxBytes: MAX_SENT_BYTES, description: PAGE_FIELD_TEXT.layout },
    entries: {
      kind: "json",
      of: "array",
      maxBytes: MAX_ENTRIES_BYTES,
      optional: true,
      description: PAGE_FIELD_TEXT.entries,
    },
    replace_recorded: { kind: "boolean", description: PAGE_FIELD_TEXT.replaceRecorded },
  },
  outputSchema: output({ status: S, page: O, entries: I, waiting: I, expires: S, next: S }, ["status", "page"]),
  async run(args, { record, plan, clock }) {
    const boards = record.snapshot.boards;
    if (!boards) return refuse("not_available", PAGE_ERRORS.notYet);
    const sent = sentPage(args.json("page"), boards);
    if (!sent.ok) return sent;
    const { board, held } = sent;
    // The app gives each page an id of its own, so one sent again under the first id is either meant for that page or is another.
    const same = held ? undefined : boards.find(({ layout }) => isPageOf(layout.id, board.id));
    if (same) return invalid(PAGE_ERRORS.pageExists(board.id, same.layout.id, agentName(same.layout.title)));
    if (!held && boards.length >= MAX_BOARDS) return invalid(PAGE_ERRORS.tooManyPages(listedPages(boards)));
    const agreed = args.flag("replace_recorded");
    const refused = held && replaces(held, board, agreed);
    if (refused) return refused;
    const read = sentEntries(args, board, clock);
    if (!read.ok) return read;
    const { entries } = read;
    const written = await plan.write({
      v: 1,
      board: {
        id: board.id,
        layout: board,
        ...(entries.length ? { entries } : {}),
        ...(held && agreed ? { replace: true } : {}),
      },
    });
    return answer(
      written,
      compact({ page: named(board), entries: entries.length || undefined }),
      held?.state === "on" ? PAGE_NEXT.changed : PAGE_NEXT.offered,
    );
  },
};

export const addPageEntries: ToolDefinition = {
  name: "add_page_entries",
  ...PAGE_TOOL_TEXT.add_page_entries,
  personal: true,
  plans: true,
  // It only adds; a call repeated after another one records the same again.
  hints: { readOnly: false, destructive: false, idempotent: false },
  params: {
    page: { kind: "text", description: PAGE_FIELD_TEXT.addTo },
    entries: { kind: "json", of: "array", maxBytes: MAX_ENTRIES_BYTES, description: PAGE_FIELD_TEXT.add },
  },
  outputSchema: output({ status: S, page: O, entries: I, waiting: I, expires: S, next: S }, ["status", "page"]),
  async run(args, { record, plan, clock }) {
    const boards = record.snapshot.boards;
    if (!boards) return refuse("not_available", PAGE_ERRORS.notYet);
    const id = args.text("page").trim();
    const held = boards.find(({ layout }) => layout.id === id);
    if (!held) return refuse("unknown_page", PAGE_ERRORS.unknownPage(id, listedPages(boards)));
    const layout = readBoard(held.layout);
    if (layout.kind !== "ok") return refuse("not_available", PAGE_ERRORS.unreadable(agentName(held.layout.title)));
    const read = sentEntries(args, layout.board, clock);
    if (!read.ok) return read;
    if (!read.entries.length) return invalid(PAGE_ERRORS.badEntries(["entries is empty"]));
    return answer(
      await plan.write({ v: 1, board: { id, entries: read.entries } }),
      { page: named(layout.board), entries: read.entries.length },
      PAGE_NEXT.changed,
    );
  },
};
