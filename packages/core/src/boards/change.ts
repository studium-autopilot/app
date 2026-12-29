/** What an assistant's change does to a board already in use: what a new layout would take off the page, and entries it adds. */
import { isIsoDate, type IsoDate } from "../time/isoDate";
import { boardLog, readValues } from "./entries";
import type { Board, BoardEntry } from "./types";

/**
 * What the student could no longer see recorded under `after`: a log or field that is gone or records something else, an option that
 * is gone (its entries leave every figure and chart that asks for it), and of `ticked` (`checklist/item`) what no list holds any
 * more. By name, as `log`, `log.field`, `log.field "option"` or `checklist/item`. The entries themselves stay stored whatever the
 * layout, so putting it back shows them again.
 */
export function lostFields(before: Board, after: Board, ticked: readonly string[] = []): string[] {
  const fields = before.logs.flatMap((log) => {
    const now = boardLog(after, log.id);
    if (!now) return [log.id];
    return log.fields.flatMap((field) => {
      const same = now.fields.find((one) => one.id === field.id && one.kind === field.kind && one.unit === field.unit);
      if (!same) return [`${log.id}.${field.id}`];
      const gone = (field.options ?? []).filter((option) => !same.options?.includes(option));
      return gone.map((option) => `${log.id}.${field.id} ${JSON.stringify(option)}`);
    });
  });
  const lists = (board: Board) => board.blocks.filter((block) => block.kind === "checklist");
  // A tick belongs to its day or week, so a list that starts over at another pace shows none of the old ones.
  const kept = new Set(
    lists(after).flatMap((list) => {
      const old = lists(before).find((one) => one.id === list.id);
      const same = (old?.repeat ?? "never") === (list.repeat ?? "never");
      return same ? list.items.map((item) => `${list.id}/${item.id}`) : [];
    }),
  );
  return [...fields, ...ticked.filter((item) => !kept.has(item))];
}

/** An entry as an assistant sends it: the app gives it its id. */
export type NewEntry = Omit<BoardEntry, "id">;

/** Entries of one change at most. */
export const MAX_NEW_ENTRIES = 100;

export type EntriesRead = { kind: "ok"; entries: NewEntry[] } | { kind: "refused"; problems: string[] };

/**
 * Entries for `board`, each checked as the page's own form checks one; a problem names its place (`entries[2]`). An entry without a
 * day is today's. `values` holds the fields by id; a field at the entry's own level is read too, as models write it there.
 */
export function readNewEntries(value: unknown, board: Board, today: IsoDate): EntriesRead {
  if (!Array.isArray(value) || !value.length)
    return { kind: "refused", problems: ["entries must be a list of entries"] };
  if (value.length > MAX_NEW_ENTRIES)
    return { kind: "refused", problems: [`entries has ${value.length} entries; at most ${MAX_NEW_ENTRIES} at once`] };
  const problems: string[] = [];
  const entries = value.flatMap((one: unknown, i): NewEntry[] => {
    const refuse = (problem: string) => {
      problems.push(`entries[${i}] ${problem}`);
      return [];
    };
    if (typeof one !== "object" || one === null) return refuse("must be an object");
    const { log: id, date = today, values, ...beside } = one as Record<string, unknown>;
    const log =
      typeof id === "string" ? boardLog(board, id) : board.logs.length === 1 && !id ? board.logs[0] : undefined;
    if (!log)
      return refuse(
        `needs log, one of: ${board.logs.map((held) => held.id).join(", ") || "none, the page has no log"}`,
      );
    if (!isIsoDate(date)) return refuse("date must be a day as YYYY-MM-DD");
    if (date > today) return refuse(`date ${date} is yet to come; today is ${today}`);
    const given = { ...beside, ...(typeof values === "object" && values !== null ? values : {}) };
    const unknown = Object.keys(given).filter((key) => !log.fields.some((field) => field.id === key));
    if (unknown.length) return refuse(`has no field ${unknown.map((key) => JSON.stringify(key)).join(", ")}`);
    const read = readValues(log, given);
    if (read) return [{ log: log.id, date, values: read }];
    const wanted = log.fields.flatMap((field) =>
      field.kind === "number"
        ? [`${field.id} (a number)`]
        : field.kind === "choice"
          ? [`${field.id} (one of ${field.options?.map((option) => JSON.stringify(option)).join(", ")})`]
          : [],
    );
    return refuse(`needs ${wanted.join(" and ")}`);
  });
  return problems.length ? { kind: "refused", problems } : { kind: "ok", entries };
}
