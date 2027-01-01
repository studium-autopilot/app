/** A row of the app as the values of its page in Notion, and what of them changed. */
import type { Json } from "./client";
import type { EntryRow, FileRow, NotionWords, PropName, TaskRow } from "./model";
import { value } from "./properties";
import type { PropNames } from "./structure";

export type Values = Partial<Record<PropName, Json>>;

export const entryValues = (row: EntryRow, words: NotionWords): Values => ({
  title: value.title(row.title),
  when: value.date(row.when),
  kind: value.select(words.kinds[row.kind].name),
  module: value.select(row.module),
  place: value.text(row.place),
  hint: value.text(row.hint),
  link: value.url(row.link),
  // A lesson's box is the student's alone.
  ...(row.tickable ? { done: value.checkbox(row.done) } : {}),
  key: value.text(row.id),
});
export const taskValues = (row: TaskRow): Values => ({
  title: value.title(row.title),
  done: value.checkbox(row.done),
  when: value.date(row.due === undefined ? null : { date: row.due }),
  module: value.select(row.module),
  key: value.text(row.id),
});
/** Without the file itself and the key, which go with an upload. */
export const fileValues = (row: FileRow): Values => ({
  title: value.title(row.title),
  module: value.select(row.module),
  folder: value.text(row.folder),
  changed: value.date(row.changed === undefined ? null : { date: row.changed }),
  hint: value.text(row.hint),
  link: value.url(row.link),
});

/** The values that differ, or all without `before`. */
export function changed(now: Values, before: Values | null): Values {
  if (before === null) return now;
  return Object.fromEntries(
    Object.entries(now).filter(([prop, v]) => JSON.stringify(v) !== JSON.stringify(before[prop as PropName])),
  );
}

/** The values under the names the properties have now; one the student deleted is left out. */
export const named = (values: Values, names: PropNames): Json =>
  Object.fromEntries(
    Object.entries(values).flatMap(([prop, v]) => {
      const name = names[prop as PropName];
      return name === undefined ? [] : [[name, v]];
    }),
  );
