/**
 * One sync with the student's Notion. It first reads what is there, takes in what the student did (`incoming.ts`), then writes
 * only what changed in the app since both sides last agreed. So a title, a colour or a note the student gives a row stays; a row
 * they delete stays deleted; and a page with something written in it is never thrown away. It may stop anywhere: the next one
 * finds what is there by the key in each row and goes on.
 */
import type { ModuleCode } from "@studium-autopilot/core";
import {
  notionClient,
  NotionStop,
  type Json,
  type NotionClient,
  type NotionClientDeps,
  type StopReason,
} from "./client";
import { byKey, newTasks, sameTask, taskFrom, ticksFrom, type Incoming } from "./incoming";
import type { EntryRow, ModuleRow, NotionWords, SourceName, StudyRows, TaskRow } from "./model";
import { value } from "./properties";
import { remoteRows, type RemoteRow } from "./remote";
import { changed, entryValues, moduleValues, named, taskValues, type Values } from "./rowValues";
import type { Known, NotionState, SourceRef, Structure } from "./state";
import { currentNames, ensureStructure, type PropNames } from "./structure";

export interface NotionSyncDeps extends NotionClientDeps {
  words: NotionWords;
  /** What the app wants in Notion now. */
  rows(): StudyRows;
  /** Takes the student's changes into the app; `rows` then says what the app wants after them. */
  apply(changes: readonly Incoming[]): Promise<void>;
  keep(state: NotionState): Promise<void>;
  progress(done: number, total: number): void;
  /** Notion refused one row's values: it is left out, the others go on. For the log: Notion's code only. */
  refused(code: string | null): void;
}

export type SyncEnd =
  | { kind: "done"; state: NotionState }
  | { kind: "stopped"; reason: StopReason; code: string | null; state: NotionState };

/** The state is stored after this many writes, so a sync that is killed repeats few. */
const KEEP_EVERY = 20;

const lastDayOf = (row: EntryRow) => row.when.endDate ?? row.when.date;

interface Work {
  client: NotionClient;
  structure: Structure;
  names: Record<SourceName, PropNames>;
}
const sourceOf = ({ structure }: Work, name: SourceName) => (structure.sources[name] as SourceRef).source;

/** Whether a row this device knows, but the list didn't show, is deleted: a page made a moment ago may be missing there. */
async function isDeleted(work: Work, name: SourceName, page: string): Promise<boolean> {
  const found = await work.client.find(`pages/${page}`);
  if (found === null || found.in_trash === true) return true;
  const parent = found.parent as Json | undefined;
  return parent?.data_source_id !== undefined && parent.data_source_id !== sourceOf(work, name);
}

export async function syncNotion(deps: NotionSyncDeps, stored: NotionState): Promise<SyncEnd> {
  let state = { ...stored };
  const keep = (next: Partial<NotionState> = {}) => {
    state = { ...state, ...next };
    return deps.keep(state);
  };
  try {
    const client = notionClient(deps);
    const structure = await ensureStructure(client, state.structure, deps.words, (next) => keep({ structure: next }));
    const work: Work = { client, structure, names: await currentNames(client, structure) };
    await run(deps, work, () => state, keep);
    await keep();
    return { kind: "done", state };
  } catch (error) {
    if (!(error instanceof NotionStop)) throw error;
    await deps.keep(state);
    return { kind: "stopped", reason: error.reason, code: error.code, state };
  }
}

async function run(
  deps: NotionSyncDeps,
  work: Work,
  current: () => NotionState,
  keep: (next?: Partial<NotionState>) => Promise<void>,
): Promise<void> {
  const { client, names } = work;
  const { words } = deps;
  let writes = 0;
  let total = 0;
  const wrote = async () => {
    writes++;
    deps.progress(writes, Math.max(total, writes));
    if (writes % KEEP_EVERY === 0) await keep();
  };
  const set = <N extends SourceName>(name: N, id: string, known: NotionState[N][string] | null) => {
    const next = { ...current()[name] } as Record<string, NotionState[N][string]>;
    if (known === null) delete next[id];
    else next[id] = known;
    return next as unknown as NotionState[N];
  };
  /** The state in memory alone; `wrote` and the end store it. */
  const mark = <N extends SourceName>(name: N, id: string, known: NotionState[N][string] | null) => {
    Object.assign(current(), { [name]: set(name, id, known) });
  };
  const create = async (name: SourceName, values: Values): Promise<string> => {
    const page = await client.send("POST", "pages", {
      parent: { type: "data_source_id", data_source_id: sourceOf(work, name) },
      properties: named(values, names[name]),
      notifications: { mode: "silent" },
    });
    if (typeof page.id !== "string") throw new NotionStop("refused", "no_id");
    return page.id;
  };
  const update = (name: SourceName, page: string, values: Values) =>
    client.send("PATCH", `pages/${page}`, {
      properties: named(values, names[name]),
      notifications: { mode: "silent" },
    });

  /** One row's write. A row Notion refuses must not hold up the others, now or at every later sync. */
  const attempt = async (write: () => Promise<void>): Promise<void> => {
    try {
      await write();
    } catch (error) {
      if (!(error instanceof NotionStop) || error.reason !== "refused") throw error;
      deps.refused(error.code);
      return;
    }
    await wrote();
  };

  // The modules first: the calendar and the to-dos point to their pages.
  const modules = byKey(
    await remoteRows(client, sourceOf(work, "modules"), names.modules),
    (key) => current().modules[key]?.page,
  ).rows;
  let wanted = deps.rows();
  await dropDeleted("modules", modules);
  total = wanted.modules.filter((row) => !current().modules[row.code]).length;
  for (const row of wanted.modules) {
    const known = current().modules[row.code];
    if (known?.page === null) continue;
    const page = known?.page ?? modules.get(row.code)?.page;
    const values = changed(moduleValues(row), known ? moduleValues(known.row) : null);
    if (page !== undefined && !Object.keys(values).length) continue;
    // Found again (another device made it): the name may be the student's own by now.
    const { title: _title, ...facts } = values;
    await attempt(async () => {
      if (page === undefined) return mark("modules", row.code, { page: await create("modules", values), row });
      await update("modules", page, known ? values : facts);
      mark("modules", row.code, { page, row });
    });
  }
  const pageOf = (code: ModuleCode) => current().modules[code]?.page ?? undefined;
  const codes = new Map(
    Object.entries(current().modules).flatMap(([code, { page }]) =>
      page ? [[page, code as ModuleCode] as const] : [],
    ),
  );

  // What the student did there, taken in before anything is written over it.
  const taskList = await remoteRows(client, sourceOf(work, "tasks"), names.tasks);
  const tasks = byKey(taskList, (key) => current().tasks[key]?.page);
  const entries = byKey(
    await remoteRows(client, sourceOf(work, "entries"), names.entries),
    (key) => current().entries[key]?.page,
  ).rows;
  wanted = deps.rows();
  await dropDeleted("entries", entries);
  const incoming: Incoming[] =
    names.entries.done === undefined ? [] : ticksFrom(wanted.entries, entries, current().entries);
  for (const id of await dropDeleted("tasks", tasks.rows)) incoming.push({ kind: "task-delete", id });
  const inApp = new Map(wanted.tasks.map((task) => [task.id, task]));
  const agreed: Known<TaskRow>[] = [];
  for (const [id, remote] of tasks.rows) {
    const mine = inApp.get(id);
    const known = current().tasks[id];
    // Deleted in the app, or a row of another account's: below, or nobody's.
    if (!mine || known?.page === null) continue;
    const before = known?.row ?? { ...mine, done: false };
    // A property the student deleted says nothing: what the app has stays.
    const read = taskFrom(id, remote, codes, before);
    const there: TaskRow = {
      ...read,
      ...(names.tasks.done === undefined ? { done: before.done } : {}),
      ...(names.tasks.when === undefined && before.due !== undefined ? { due: before.due } : {}),
      ...(names.tasks.module === undefined && before.module !== undefined ? { module: before.module } : {}),
    };
    if (!sameTask(there, before)) {
      // Field by field: a tick in the app and a new date in Notion both count.
      const merged = mergeTask(before, mine, there);
      if (!sameTask(merged, mine)) incoming.push({ kind: "task-change", task: merged });
      agreed.push({ page: remote.page, row: there });
    } else agreed.push({ page: remote.page, row: before });
  }
  const written = newTasks(taskList, tasks.copies, tasks.rows, codes);
  for (const { task } of written) if (!inApp.has(task.id)) incoming.push({ kind: "task-add", task });
  if (incoming.length) await deps.apply(incoming);
  for (const known of agreed) mark("tasks", known.row.id, known);
  for (const change of incoming)
    if (change.kind === "tick") {
      const known = current().entries[change.id];
      if (known) mark("entries", change.id, { ...known, row: { ...known.row, done: change.done } });
    }
  await keep();
  for (const { page, task } of written) {
    await attempt(async () => {
      await update("tasks", page, { key: value.text(task.id) });
      mark("tasks", task.id, { page, row: task });
    });
  }

  // What changed in the app.
  wanted = deps.rows();
  const { today } = wanted;
  const upcoming = (row: EntryRow) => lastDayOf(row) >= today;
  const ordered = [...wanted.entries.filter(upcoming), ...wanted.entries.filter((row) => !upcoming(row)).reverse()];
  total =
    writes +
    wanted.tasks.filter((row) => !row.done && !current().tasks[row.id]).length +
    ordered.filter((row) => !current().entries[row.id] && !entries.has(row.id)).length;

  for (const row of wanted.tasks) {
    const known = current().tasks[row.id];
    if (known?.page === null) continue;
    const all = taskValues(row, words, pageOf);
    const values = known ? changed(all, taskValues(known.row, words, pageOf)) : all;
    // A to-do done before Notion ever saw it stays out: the list there starts with what is open.
    if (known ? !Object.keys(values).length : row.done) continue;
    await attempt(async () => {
      if (known?.page) await update("tasks", known.page, values);
      mark("tasks", row.id, { page: known?.page ?? (await create("tasks", values)), row });
    });
  }
  await clearGone("tasks", new Set(wanted.tasks.map((row) => row.id)), () => true);

  for (const row of ordered) {
    const known = current().entries[row.id];
    if (known?.page === null) continue;
    const there = entries.get(row.id);
    const all = entryValues(row, words, pageOf);
    if (!known && there && sameFacts(row, there)) {
      mark("entries", row.id, { page: there.page, row });
      continue;
    }
    // Found again: the title may be the student's own by now.
    const { title: _title, ...facts } = all;
    const values = known ? changed(all, entryValues(known.row, words, pageOf)) : there ? facts : all;
    if (!Object.keys(values).length) continue;
    const page = known?.page ?? there?.page;
    await attempt(async () => {
      if (page !== undefined) await update("entries", page, values);
      mark("entries", row.id, { page: page ?? (await create("entries", values)), row });
    });
  }
  await clearGone(
    "entries",
    new Set(wanted.entries.map((row) => row.id)),
    (row) => lastDayOf(row as EntryRow) >= today,
  );

  /** Rows this device knows that the student deleted in Notion: they stay so. Returns their ids. */
  async function dropDeleted(name: SourceName, there: ReadonlyMap<string, RemoteRow>): Promise<string[]> {
    const deleted: string[] = [];
    for (const [id, known] of Object.entries(current()[name]) as [string, Known<EntryRow & TaskRow & ModuleRow>][]) {
      if (known.page === null || there.get(id)?.page === known.page) continue;
      if (!(await isDeleted(work, name, known.page))) continue;
      deleted.push(id);
      mark(name, id, { page: null, row: known.row });
    }
    return deleted;
  }

  /**
   * Rows the app no longer has. An empty page goes to Notion's trash; one with something written in it stays, and a lesson or date
   * says that it is no longer in the app. What lies in the past stays as it is.
   */
  async function clearGone(
    name: "entries" | "tasks",
    kept: ReadonlySet<string>,
    ahead: (row: EntryRow | TaskRow) => boolean,
  ): Promise<void> {
    for (const [id, known] of Object.entries(current()[name])) {
      if (kept.has(id)) continue;
      if (known.page !== null && ahead(known.row)) {
        const blocks = await client.find(`blocks/${known.page}/children?page_size=1`);
        if (blocks !== null) {
          const empty = Array.isArray(blocks.results) && blocks.results.length === 0;
          if (empty) await client.send("PATCH", `pages/${known.page}`, { in_trash: true });
          else if (name === "entries") await update("entries", known.page, { hint: value.text(words.removed) });
          await wrote();
        }
      }
      mark(name, id, null);
    }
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
