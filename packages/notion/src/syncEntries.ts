/** The lessons and dates: ticks come back, everything else is the app's to know. */
import { byKey, ticksFrom } from "./incoming";
import type { EntryRow } from "./model";
import type { Part } from "./part";
import { value } from "./properties";
import { remoteRows, type RemoteRow } from "./remote";
import { changed, entryValues } from "./rowValues";

const lastDayOf = (row: EntryRow) => row.when.endDate ?? row.when.date;

export async function syncEntries(part: Part<"entries">): Promise<void> {
  const { client, deps, names, known, mark } = part;
  const { words } = deps;
  const there = byKey(await remoteRows(client, part.source, names), (key) => known()[key]?.page).rows;
  await part.dropDeleted(there);
  const ticks = names.done === undefined ? [] : ticksFrom(deps.rows().entries, there, known());
  if (ticks.length) await deps.apply(ticks);
  for (const { id, done } of ticks) {
    const before = known()[id];
    if (before) mark(id, { ...before, row: { ...before.row, done } });
  }
  await part.keep();

  const { entries, today } = deps.rows();
  const ahead = (row: EntryRow) => lastDayOf(row) >= today;
  const ordered = [...entries.filter(ahead), ...entries.filter((row) => !ahead(row)).reverse()];
  part.expect(ordered.filter((row) => !known()[row.id] && !there.has(row.id)).length);
  for (const row of ordered) {
    const before = known()[row.id];
    if (before?.page === null) continue;
    const found = there.get(row.id);
    const all = entryValues(row, words);
    if (!before && found && sameFacts(row, found)) {
      mark(row.id, { page: found.page, row });
      continue;
    }
    // Found again: the title may be the student's own by now.
    const { title: _title, ...facts } = all;
    const values = before ? changed(all, entryValues(before.row, words)) : found ? facts : all;
    if (!Object.keys(values).length) continue;
    const page = before?.page ?? found?.page;
    await part.attempt(async () => {
      if (page !== undefined) await part.update(page, values);
      mark(row.id, { page: page ?? (await part.create(values)), row });
    });
  }
  // What lies in the past stays as it is.
  const kept = new Set(entries.map((row) => row.id));
  for (const [id, { page, row }] of Object.entries(known())) {
    if (kept.has(id)) continue;
    if (page !== null && ahead(row)) await part.clear(page, { hint: value.text(words.removed) });
    mark(id, null);
  }
}

/** What the app shows of a row found again is already there: no write needed. */
function sameFacts(row: EntryRow, there: RemoteRow): boolean {
  const { date, start } = row.when;
  const hour =
    start === undefined
      ? undefined
      : `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`;
  return (
    there.day === date &&
    there.hour === hour &&
    there.place === (row.place ?? "") &&
    there.hint === (row.hint ?? "") &&
    (!row.tickable || there.done === row.done)
  );
}
