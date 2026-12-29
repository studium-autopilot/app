/** The to-dos, both ways: what the student wrote, changed, ticked or deleted there comes first, then what changed in the app. */
import { byKey, changeOf, newTasks, sameTask, taskFrom, taskIdOf, type Incoming } from "./incoming";
import type { TaskRow } from "./model";
import type { Part } from "./part";
import { optionOf, titleOf, value } from "./properties";
import { remoteRows, type RemoteRow } from "./remote";
import { changed, taskValues } from "./rowValues";
import type { Known } from "./state";

/** As Notion keeps it: a module's name there may have lost a comma, a title the space around it. */
const asThere = (task: TaskRow): TaskRow => ({
  ...task,
  title: titleOf(task.title),
  ...(task.module === undefined ? {} : { module: optionOf(task.module) }),
});

export async function syncTasks(part: Part<"tasks">): Promise<void> {
  const { client, deps, names, known, mark } = part;
  const ours = new Set(deps.rows().modules.map(optionOf));
  const inApp = new Map(deps.rows().tasks.map((task) => [task.id, asThere(task)]));
  /** Pages whose to-do the app has already, taken in by another device or a sync cut off before it wrote the key. */
  const unkeyed = new Map<string, string>();
  const list = (await remoteRows(client, part.source, names)).map((row): RemoteRow => {
    const id = taskIdOf(row.page);
    const taken = inApp.has(id) || known()[id]?.page === row.page;
    if (taken && row.key !== id) unkeyed.set(row.page, id);
    return {
      ...row,
      ...(taken ? { key: id } : {}),
      ...(row.module == null || ours.has(row.module) ? {} : { module: null }),
    };
  });
  const there = byKey(list, (key) => known()[key]?.page);
  await part.dropDeleted(there.rows);
  // Every one marked as deleted that the app still has, not only those found now: an earlier sync may have ended in between.
  const incoming: Incoming[] = [...inApp.keys()]
    .filter((id) => known()[id]?.page === null)
    .map((id) => ({ kind: "task-delete", id }));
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
    const change = changeOf(before, mine, now);
    if (change) incoming.push({ kind: "task-change", id, change });
    agreed.push({ page: remote.page, row: now });
  }
  const me = there.copies.length ? await part.me() : { id: null, owner: null };
  const written = newTasks(list, there.copies, there.rows, me);
  for (const { task } of written) incoming.push({ kind: "task-add", task });
  if (incoming.length) await deps.apply(incoming);
  for (const row of agreed) mark(row.row.id, row);
  // Known before its key is there: whatever the student changes until that is written still counts as their change.
  for (const { page, task } of written) {
    mark(task.id, { page, row: task });
    unkeyed.set(page, task.id);
  }
  await part.keep();
  for (const [page, id] of unkeyed)
    if (known()[id]?.page === page)
      await part.attempt(async () => void (await part.update(page, { key: value.text(id) })));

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
  for (const [id, { page, row }] of Object.entries(known())) {
    if (kept.has(id)) continue;
    if (page !== null) await part.clear(page, row.title, null);
    mark(id, null);
  }
}
