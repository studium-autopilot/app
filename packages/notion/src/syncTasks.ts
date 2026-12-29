/** The to-dos, both ways: what the student wrote, changed, ticked or deleted there comes first, then what changed in the app. */
import { byKey, newTasks, sameTask, taskFrom, type Incoming } from "./incoming";
import type { TaskRow } from "./model";
import type { Part } from "./part";
import { optionOf, value } from "./properties";
import { remoteRows, type RemoteRow } from "./remote";
import { changed, taskValues } from "./rowValues";
import type { Known } from "./state";

/** As Notion keeps it: a module's name there may have lost a comma. */
const asThere = (task: TaskRow): TaskRow =>
  task.module === undefined ? task : { ...task, module: optionOf(task.module) };

export async function syncTasks(part: Part<"tasks">): Promise<void> {
  const { client, deps, names, known, mark } = part;
  const ours = new Set(deps.rows().modules.map(optionOf));
  const list = (await remoteRows(client, part.source, names)).map((row): RemoteRow =>
    row.module == null || ours.has(row.module) ? row : { ...row, module: null },
  );
  const there = byKey(list, (key) => known()[key]?.page);
  const incoming: Incoming[] = (await part.dropDeleted(there.rows)).map((id) => ({ kind: "task-delete", id }));
  const inApp = new Map(deps.rows().tasks.map((task) => [task.id, asThere(task)]));
  const agreed: Known<TaskRow>[] = [];
  for (const [id, remote] of there.rows) {
    const mine = inApp.get(id);
    // Deleted in the app, or a row of another account's: below, or nobody's.
    if (!mine || known()[id]?.page === null) continue;
    const before = known()[id]?.row ?? { ...mine, done: false };
    const read = taskFrom(id, remote, before);
    // A property the student deleted says nothing: what the app has stays.
    const now: TaskRow = {
      ...read,
      ...(names.done === undefined ? { done: before.done } : {}),
      ...(names.when === undefined && before.due !== undefined ? { due: before.due } : {}),
      ...(names.module === undefined && before.module !== undefined ? { module: before.module } : {}),
    };
    if (sameTask(now, before)) {
      agreed.push({ page: remote.page, row: before });
      continue;
    }
    // Field by field: a tick in the app and a new date in Notion both count.
    const merged = mergeTask(before, mine, now);
    if (!sameTask(merged, mine)) incoming.push({ kind: "task-change", task: merged });
    agreed.push({ page: remote.page, row: now });
  }
  const written = newTasks(list, there.copies, there.rows);
  for (const { task } of written) if (!inApp.has(task.id)) incoming.push({ kind: "task-add", task });
  if (incoming.length) await deps.apply(incoming);
  for (const row of agreed) mark(row.row.id, row);
  await part.keep();
  for (const { page, task } of written)
    await part.attempt(async () => {
      await part.update(page, { key: value.text(task.id) });
      mark(task.id, { page, row: task });
    });

  const wanted = deps.rows().tasks.map(asThere);
  part.expect(wanted.filter((row) => !row.done && !known()[row.id]).length);
  for (const row of wanted) {
    const before = known()[row.id];
    if (before?.page === null) continue;
    const values = changed(taskValues(row), before ? taskValues(before.row) : null);
    // A to-do done before Notion ever saw it stays out: the list there starts with what is open.
    if (before ? !Object.keys(values).length : row.done) continue;
    await part.attempt(async () => {
      if (before?.page) await part.update(before.page, values);
      mark(row.id, { page: before?.page ?? (await part.create(values)), row });
    });
  }
  const kept = new Set(wanted.map((row) => row.id));
  for (const [id, { page }] of Object.entries(known())) {
    if (kept.has(id)) continue;
    if (page !== null) await part.clear(page, null);
    mark(id, null);
  }
}

/** Each field from the side that changed it; where both did, Notion's, the one the student typed. */
export function mergeTask(before: TaskRow, app: TaskRow, notion: TaskRow): TaskRow {
  const due = notion.due !== before.due ? notion.due : app.due;
  const module = notion.module !== before.module ? notion.module : app.module;
  return {
    id: app.id,
    title: notion.title !== before.title ? notion.title : app.title,
    ...(due !== undefined ? { due } : {}),
    ...(module !== undefined ? { module } : {}),
    done: notion.done !== before.done ? notion.done : app.done,
  };
}
