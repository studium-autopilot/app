/**
 * Reads a board an assistant sent. Strict: anything unknown, missing or pointing nowhere is a problem named by its path, in
 * words the assistant can act on, and a board with a problem is refused whole, so none ever draws a broken block. All problems
 * come at once: an assistant told one at a time needed a call for each.
 */
import {
  BLOCK_KINDS,
  BOARD_CAPS,
  BOARD_COLOURS,
  BOARD_SYMBOLS,
  BUCKETS,
  FIELD_KINDS,
  FOLDS,
  REPEATS,
  SPANS,
  type Board,
  type BoardBlock,
  type BoardField,
  type BoardFigure,
  type BoardLog,
} from "./types";
import { problemsOf, type Reader } from "./reader";

export type BoardRead = { kind: "ok"; board: Board } | { kind: "refused"; problems: readonly string[] };

export function readBoard(value: unknown): BoardRead {
  const { reader, problems } = problemsOf(value);
  reader.only(["id", "title", "symbol", "color", "headline", "logs", "blocks"]);
  const id = reader.id("id");
  const title = reader.text("title", BOARD_CAPS.title);
  const symbol = reader.oneOf("symbol", BOARD_SYMBOLS);
  const color = reader.has("color") ? reader.oneOf("color", BOARD_COLOURS) : BOARD_COLOURS[0];
  const logs = reader.list("logs", BOARD_CAPS.logs, 0).map(readLog);
  uniqueIds(reader, "logs", logs);
  const blocks = reader.list("blocks", BOARD_CAPS.blocks, 1).map((block) => readBlock(block, logs));
  const checklists = blocks.flatMap((block) => (block?.kind === "checklist" ? [block] : []));
  uniqueIds(reader, "blocks and logs", [...logs, ...checklists]);
  for (const log of logs) {
    if (!blocks.some((block) => block?.kind === "log" && block.log === log.id))
      reader.problem("blocks", `needs a "log" block for "${log.id}", or the student can't record anything in it`);
  }
  const headline = reader.has("headline") ? readFigure(reader.child("headline"), logs) : undefined;
  if (problems.length) return { kind: "refused", problems };
  const board = { id, title, symbol, color, ...(headline ? { headline } : {}), logs, blocks: blocks as BoardBlock[] };
  return { kind: "ok", board };
}

function uniqueIds(reader: Reader, where: string, items: readonly { id: string }[]) {
  const ids = items.map((item) => item.id);
  const twice = ids.find((id, index) => id !== "" && ids.indexOf(id) !== index);
  if (twice !== undefined) reader.problem(where, `uses the id "${twice}" twice`);
}

function readLog(log: Reader): BoardLog {
  log.only(["id", "title", "fields"]);
  const fields = log.list("fields", BOARD_CAPS.fields, 1).map(readField);
  uniqueIds(log, "fields", fields);
  return { id: log.id("id"), title: log.text("title", BOARD_CAPS.title), fields };
}

function readField(field: Reader): BoardField {
  field.only(["id", "label", "kind", "unit", "step", "options"]);
  const kind = field.oneOf("kind", FIELD_KINDS);
  const label = field.text("label", BOARD_CAPS.label);
  // The app never asks for a login here, whatever an assistant was talked into.
  if (/passwor[td]|kennwort|\bpin\b|\btan\b|zugangsdaten|log-?in/i.test(label))
    field.problem("label", "asks for login data, which a board may never do");
  if (kind !== "number")
    for (const key of ["unit", "step"]) if (field.has(key)) field.problem(key, "is only for numbers");
  if (kind !== "choice" && field.has("options")) field.problem("options", "are only for choices");
  const options = kind === "choice" ? field.texts("options", BOARD_CAPS.options, 2, BOARD_CAPS.label) : undefined;
  return {
    id: field.id("id"),
    label,
    kind,
    ...(kind === "number" && field.has("unit") ? { unit: field.text("unit", BOARD_CAPS.unit) } : {}),
    ...(kind === "number" && field.has("step") ? { step: field.positive("step") } : {}),
    ...(options ? { options } : {}),
  };
}

/** The log `key` names, or null after a problem; no second one when the logs themselves were broken. */
function logOf(at: Reader, logs: readonly BoardLog[]): BoardLog | null {
  const id = at.id("log");
  const log = logs.find((candidate) => candidate.id === id);
  if (!log && id) at.problem("log", `names no log; there are: ${logs.map((l) => l.id).join(", ") || "none"}`);
  return log ?? null;
}

function choiceOf(at: Reader, key: string, log: BoardLog | null): BoardField | null {
  const id = at.id(key);
  if (!log || !id) return null;
  const field = log.fields.find((candidate) => candidate.id === id && candidate.kind === "choice");
  if (!field) at.problem(key, `names no choice field of "${log.id}"`);
  return field ?? null;
}

/** What `fold` works on: the number field it needs, and none where it counts. */
function readMeasure(at: Reader, logs: readonly BoardLog[]) {
  const log = logOf(at, logs);
  const fold = at.oneOf("fold", FOLDS);
  if (fold === "count" || fold === "days") {
    if (at.has("field")) at.problem("field", `doesn't go with fold "${fold}", which counts entries or days`);
    return { log, fold };
  }
  const field = at.id("field");
  if (log && field && !log.fields.some((candidate) => candidate.id === field && candidate.kind === "number"))
    at.problem("field", `names no number field of "${log.id}"`);
  return { log, fold, field };
}

function readFigure(at: Reader, logs: readonly BoardLog[]): BoardFigure {
  at.only(["label", "log", "fold", "field", "over", "where", "goal", "limit"]);
  const label = at.text("label", BOARD_CAPS.label);
  const { log, fold, field } = readMeasure(at, logs);
  let where: BoardFigure["where"];
  if (at.has("where")) {
    const filter = at.child("where");
    filter.only(["field", "is"]);
    const choice = choiceOf(filter, "field", log);
    const is = filter.text("is", BOARD_CAPS.label);
    if (choice && is && !choice.options?.includes(is))
      filter.problem("is", `must be one of: ${(choice.options ?? []).join(", ")}`);
    where = { field: choice?.id ?? "", is };
  }
  if (at.has("goal") && at.has("limit"))
    at.problem("limit", "doesn't go with goal: a figure is to be reached or not passed");
  return {
    label,
    log: log?.id ?? "",
    fold,
    ...(field ? { field } : {}),
    ...(at.has("over") ? { over: at.oneOf("over", SPANS) } : {}),
    ...(where ? { where } : {}),
    ...(at.has("goal") ? { goal: at.positive("goal") } : {}),
    ...(at.has("limit") ? { limit: at.positive("limit") } : {}),
  };
}

function readBlock(at: Reader, logs: readonly BoardLog[]): BoardBlock | null {
  const kind = at.oneOf("kind", BLOCK_KINDS);
  if (!at.valid("kind")) return null;
  switch (kind) {
    case "figures":
      at.only(["kind", "items"]);
      return { kind, items: at.list("items", BOARD_CAPS.figures, 1).map((item) => readFigure(item, logs)) };
    case "chart": {
      at.only(["kind", "title", "log", "fold", "field", "shape", "by", "split"]);
      const { log, fold, field } = readMeasure(at, logs);
      const split = at.has("split") ? choiceOf(at, "split", log)?.id : undefined;
      return {
        kind,
        title: at.text("title", BOARD_CAPS.title),
        log: log?.id ?? "",
        fold,
        ...(field ? { field } : {}),
        shape: at.oneOf("shape", ["line", "bars"] as const),
        by: at.oneOf("by", BUCKETS),
        ...(split ? { split } : {}),
      };
    }
    case "days":
      at.only(["kind", "title", "log"]);
      return { kind, title: at.text("title", BOARD_CAPS.title), log: logOf(at, logs)?.id ?? "" };
    case "log":
      at.only(["kind", "log"]);
      return { kind, log: logOf(at, logs)?.id ?? "" };
    case "checklist": {
      at.only(["kind", "id", "title", "repeat", "items"]);
      const items = at.list("items", BOARD_CAPS.items, 1).map((item) => {
        item.only(["id", "text"]);
        return { id: item.id("id"), text: item.text("text", BOARD_CAPS.value) };
      });
      uniqueIds(at, "items", items);
      const repeat = at.has("repeat") ? at.oneOf("repeat", REPEATS) : "never";
      return { kind, id: at.id("id"), title: at.text("title", BOARD_CAPS.title), repeat, items };
    }
    case "text":
      at.only(["kind", "text"]);
      return { kind, text: at.text("text", BOARD_CAPS.text) };
  }
}
