/** `pages`: the student's own pages as the snapshot has them, every number as the app worked it out. */
import type { AgentBoard } from "@studium-autopilot/core";
import { agentName } from "../sanitize";
import { fitList, toolError, type Json } from "../tools/result";
import { A, compact, I, O, output, personal, S } from "../tools/rows";
import { READ_ONLY, type ToolDefinition } from "../tools/types";
import { PAGE_ERRORS, PAGE_FIELD_TEXT, PAGE_NEXT, PAGE_TOOL_TEXT, type ListedPage } from "./boardText";

export const listedPages = (boards: readonly AgentBoard[]): ListedPage[] =>
  boards.map(({ layout }) => ({ id: layout.id, title: agentName(layout.title) }));

const figureRows = (board: AgentBoard): Json[] =>
  board.figures.map(({ label, over, value }) => ({ label, ...(over ? { over } : {}), value }));

function pageRow(board: AgentBoard): Json {
  return compact({
    id: board.layout.id,
    title: board.layout.title,
    color: board.layout.color,
    proposed: board.state === "offered",
    entries: board.entries,
    last_entry: board.latest[0]?.date,
    figures: figureRows(board),
  });
}

function pageDetail(board: AgentBoard): Json {
  const latest = board.latest.map(({ log, date, values }) => ({ log, date, values }));
  return compact({
    page: board.layout,
    proposed: board.state === "offered",
    entries: board.entries,
    figures: figureRows(board),
    ticked: board.ticked,
    latest,
    next: latest.length < board.entries ? PAGE_NEXT.older(latest.length, board.entries) : undefined,
  });
}

export const pages: ToolDefinition = {
  name: "pages",
  ...PAGE_TOOL_TEXT.pages,
  personal: true,
  plans: true,
  hints: READ_ONLY,
  params: { page: { kind: "text", optional: true, description: PAGE_FIELD_TEXT.page } },
  outputSchema: output({ as_of: O, pages: A, page: O, entries: I, figures: A, ticked: A, latest: A, next: S }, [
    "as_of",
  ]),
  async run(args, { record, clock }) {
    const boards = record.snapshot.boards;
    if (!boards) return { ok: false, error: toolError("not_available", PAGE_ERRORS.notYet) };
    const id = args.text("page").trim();
    if (id === "") return { ok: true, value: personal(record, clock.now(), { pages: boards.map(pageRow) }) };
    const board = boards.find(({ layout }) => layout.id === id);
    if (!board)
      return { ok: false, error: toolError("unknown_page", PAGE_ERRORS.unknownPage(id, listedPages(boards))) };
    const value = personal(record, clock.now(), pageDetail(board));
    const all = value.latest as readonly unknown[] | undefined;
    return {
      ok: true,
      value: fitList(value, "latest", (left) => PAGE_NEXT.older(all?.indexOf(left) ?? 0, board.entries)),
    };
  },
};
