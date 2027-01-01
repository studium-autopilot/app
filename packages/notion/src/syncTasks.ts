/** The to-dos, both ways: what the student wrote, changed, ticked or deleted there comes first, then what changed in the app. */
import { byId, changeOf, sameTask, taskFrom, taskIdOf, type Incoming } from "./incoming";
import type { TaskRow } from "./model";
import type { Part } from "./part";
import { optionOf, titleOf, value } from "./properties";
import { remoteRows, type RemoteRow } from "./remote";
import { changed, taskValues } from "./rowValues";

/**
 * Every row by its to-do's id. One the student wrote goes by its page, as does their copy of another, so whether the app got to
 * write its key there makes no difference.
 */
async function rowsById({ client, deps, names, source, known, me }: Part<"tasks">): Promise<Map<string, RemoteRow>> {
  const ours = new Set(deps.rows().modules.map(optionOf));
  const list = (await remoteRows(client, source, names)).map((row) => ({
    ...row,
    id: row.key || taskIdOf(row.page),
    module: row.module == null || ours.has(row.module) ? row.module : null,
  }));
  const { rows, copies } = byId(list, (id) => known()[id]?.page);
  if (copies.length) {
    // The second row of two devices that made one at the same time is the app's own, not a copy.
    const { owner } = await me();
    for (const copy of copies) if (copy.createdBy === owner) rows.set(taskIdOf(copy.page), copy);
  }
  return rows;
}

export async function syncTasks(part: Part<"tasks">): Promise<void> {
  const { deps, names, known, mark } = part;
  const inApp = () => deps.rows().tasks.map((task) => ({ ...task, title: titleOf(task.title) }));
  const there = await rowsById(part);
  await part.dropDeleted(there);
  const mine = new Map(inApp().map((task) => [task.id, task]));
  // Every one marked as deleted that the app still has, not only those found now: an earlier sync may have ended in between.
  const incoming: Incoming[] = [...mine.keys()]
    .filter((id) => known()[id]?.page === null)
    .map((id) => ({ kind: "task-delete", id }));
  const agreed: { page: string; row: TaskRow }[] = [];
  const written: typeof agreed = [];
  for (const [id, remote] of there) {
    const task = mine.get(id);
    const last = known()[id];
    if (!task) {
      const row = taskFrom(id, remote);
      // Any other was deleted in the app (below), or is a row of another account's.
      if (!last && remote.key !== id && row.title !== "") written.push({ page: remote.page, row });
      continue;
    }
    if (last?.page === null) continue;
    const before = last?.row ?? { ...task, done: false };
    const read = taskFrom(id, remote, before);
    // A property the student deleted says nothing: what the app has stays.
    const now: TaskRow = {
      ...read,
      ...(names.done === undefined ? { done: before.done } : {}),
      ...(names.when === undefined && before.due !== undefined ? { due: before.due } : {}),
      ...(names.module === undefined && before.module !== undefined ? { module: before.module } : {}),
    };
    // Field by field: a tick in the app and a new date in Notion both count.
    const change = sameTask(now, before) ? null : changeOf(before, task, now);
    if (change) incoming.push({ kind: "task-change", id, change });
    agreed.push({ page: remote.page, row: now });
  }
  incoming.push(...written.map(({ row }) => ({ kind: "task-add" as const, task: row })));
  if (incoming.length) await deps.apply(incoming);
  for (const one of [...agreed, ...written]) mark(one.row.id, one);
  await part.keep();
  for (const { page, row } of written)
    await part.attempt(async () => void (await part.update(page, { key: value.text(row.id) })));

  const wanted = inApp();
  part.expect(wanted.filter((row) => !row.done && known()[row.id]?.page === undefined).length);
  for (const row of wanted) {
    const last = known()[row.id];
    if (last?.page === null) continue;
    const before = last?.page === undefined ? undefined : last;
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
    // A page that stays for its notes says by its key that it is no new to-do.
    const at = page === undefined ? there.get(id)?.page : page;
    if (at != null) await part.clear(at, row.title, { key: value.text(id) });
    mark(id, null);
  }
}
