/** One part's turn in a sync: its database, what this device knows of its rows, and the writes every part makes the same way. */
import { NotionStop, type Json, type NotionClient, type NotionClientDeps } from "./client";
import type { Incoming } from "./incoming";
import type { FileRow, NotionWords, SourceName, StudyRows } from "./model";
import type { RemoteRow } from "./remote";
import { named, type Values } from "./rowValues";
import type { NotionState, SourceRef } from "./state";
import type { PropNames } from "./structure";

export interface NotionSyncDeps extends NotionClientDeps {
  words: NotionWords;
  /** The parts the student has switched on. */
  parts: readonly SourceName[];
  /** What the app wants in Notion now. */
  rows(): StudyRows;
  files(): Promise<readonly FileRow[]>;
  /** A file's content; null when it can't be read now. */
  content(id: string): Promise<Uint8Array | null>;
  /** Takes the student's changes into the app; `rows` then says what the app wants after them. */
  apply(changes: readonly Incoming[]): Promise<void>;
  keep(state: NotionState): Promise<void>;
  /** The student deleted this part's database in Notion: it is switched off, not made again. */
  gone(name: SourceName): Promise<void>;
  progress(name: SourceName, done: number, total: number): void;
  /** Notion refused one row's values: it is left out, the others go on. For the log: Notion's code only. */
  refused(code: string | null): void;
}

/** The state in memory, and when it is stored. */
export interface Memory {
  current(): NotionState;
  keep(next?: Partial<NotionState>): Promise<void>;
}

type KnownIn<N extends SourceName> = NotionState[N][string];

/** The state is stored after this many writes, so a sync that is killed repeats few. */
const KEEP_EVERY = 20;

export function partOf<N extends SourceName>(
  name: N,
  client: NotionClient,
  ref: SourceRef,
  names: PropNames,
  deps: NotionSyncDeps,
  memory: Memory,
) {
  let writes = 0;
  let total = 0;
  const known = (): Readonly<Record<string, KnownIn<N>>> =>
    memory.current()[name] as unknown as Readonly<Record<string, KnownIn<N>>>;
  /** In memory alone; `wrote` and the end store it. */
  const mark = (id: string, row: KnownIn<N> | null) => {
    const next: Record<string, KnownIn<N>> = { ...known() };
    if (row === null) delete next[id];
    else next[id] = row;
    Object.assign(memory.current(), { [name]: next });
  };
  const wrote = async () => {
    writes++;
    deps.progress(name, writes, Math.max(total, writes));
    if (writes % KEEP_EVERY === 0) await memory.keep();
  };
  return {
    client,
    deps,
    names,
    source: ref.source,
    known,
    mark,
    keep: () => memory.keep(),
    /** How many writes this turn expects, for the settings' count. */
    expect: (count: number) => void (total = writes + count),
    async create(values: Values, children?: readonly Json[]): Promise<string> {
      const page = await client.send("POST", "pages", {
        parent: { type: "data_source_id", data_source_id: ref.source },
        properties: named(values, names),
        ...(children?.length ? { children } : {}),
        notifications: { mode: "silent" },
      });
      if (typeof page.id !== "string") throw new NotionStop("refused", "no_id");
      return page.id;
    },
    update: (page: string, values: Values) =>
      client.send("PATCH", `pages/${page}`, {
        properties: named(values, names),
        notifications: { mode: "silent" },
      }),
    /** One row's write. A row Notion refuses must not hold up the others, now or at every later sync. */
    async attempt(write: () => Promise<void>): Promise<void> {
      try {
        await write();
      } catch (error) {
        if (!(error instanceof NotionStop) || error.reason !== "refused") throw error;
        deps.refused(error.code);
        return;
      }
      await wrote();
    },
    wrote,
    /** Rows this device knows that the student deleted in Notion: they stay so. Returns their ids. */
    async dropDeleted(there: ReadonlyMap<string, RemoteRow>): Promise<string[]> {
      const deleted: string[] = [];
      for (const [id, row] of Object.entries(known())) {
        if (row.page === null || there.get(id)?.page === row.page) continue;
        // The list may not show a page made a moment ago.
        const found = await client.find(`pages/${row.page}`);
        const parent = found?.parent as Json | undefined;
        const here = parent?.data_source_id === undefined || parent.data_source_id === ref.source;
        if (found !== null && found.in_trash !== true && here) continue;
        deleted.push(id);
        mark(id, { ...row, page: null });
      }
      return deleted;
    },
    /**
     * A row the app no longer has. An empty page goes to Notion's trash; one with something written in it stays, with `values`
     * saying so.
     */
    async clear(page: string, values: Values | null): Promise<void> {
      const blocks = await client.find(`blocks/${page}/children?page_size=1`);
      if (blocks === null) return;
      if (Array.isArray(blocks.results) && blocks.results.length === 0)
        await client.send("PATCH", `pages/${page}`, { in_trash: true });
      else if (values !== null) await this.update(page, values);
      await wrote();
    },
  };
}
export type Part<N extends SourceName> = ReturnType<typeof partOf<N>>;
