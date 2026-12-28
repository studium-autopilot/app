/** A row of the app as the values of its page in Notion, and what of them changed. */
import type { ModuleCode } from "@studium-autopilot/core";
import type { Json } from "./client";
import type { EntryRow, ModuleRow, NotionWords, PropName, TaskRow } from "./model";
import { value } from "./properties";
import type { PropNames } from "./structure";

export type Values = Partial<Record<PropName, Json>>;

export const entryValues = (
  row: EntryRow,
  words: NotionWords,
  module: (code: ModuleCode) => string | undefined,
): Values => ({
  title: value.title(row.title),
  when: value.date(row.when),
  kind: value.select(words.kinds[row.kind].name),
  module: value.relation(row.module && module(row.module)),
  place: value.text(row.place),
  hint: value.text(row.hint),
  link: value.url(row.link),
  // A lesson's box is the student's alone.
  ...(row.tickable ? { done: value.checkbox(row.done) } : {}),
  key: value.text(row.id),
});
export const taskValues = (
  row: TaskRow,
  _words: NotionWords,
  module: (code: ModuleCode) => string | undefined,
): Values => ({
  title: value.title(row.title),
  done: value.checkbox(row.done),
  when: value.date(row.due === undefined ? null : { date: row.due }),
  module: value.relation(row.module && module(row.module)),
  key: value.text(row.id),
});
export const moduleValues = (row: ModuleRow): Values => ({
  title: value.title(row.name),
  code: value.text(row.code),
  semester: value.select(row.semester),
  ects: value.number(row.ects),
  status: value.select(row.status),
  key: value.text(row.code),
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
