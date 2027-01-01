/** One part's turn in a sync: its database, what this device knows of its rows, and the writes every part makes the same way. */
import { isJson, NotionStop, type Json, type NotionClient, type NotionClientDeps } from "./client";
import type { Incoming } from "./incoming";
import type { FileRow, NotionWords, SourceName, StudyRows } from "./model";
import { hasOwnValues, titleNow, type RemoteRow } from "./remote";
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
  /**
   * The student deleted this part's database in Notion: it is switched off, not made again. Stored with `state`, which no longer
   * knows the database, in one step: with only one of them stored, the next sync would make the database anew.
   */
  gone(name: SourceName, state: NotionState): Promise<void>;
  progress(name: SourceName, done: number, total: number): void;
  /** Notion refused one row's values: it is left out, the others go on. For the log: Notion's code only. */
  refused(code: string | null): void;
}

/** Who the app is in the student's workspace: what it made there and what they made can be told apart, and how large a file may be. */
export interface Me {
  /** The connection's own user: what the app makes is by it. */
  id: string | null;
  /** The student who connected it. */
  owner: string | null;
  /** The largest file the workspace takes: 5 GB on the Education Plan, 5 MB on the free one. */
  largest: number;
}

async function readMe(client: NotionClient): Promise<Me> {
  const me = await client.find("users/me");
  const bot = isJson(me?.bot) ? me.bot : {};
  const owner = isJson(bot.owner) && isJson(bot.owner.user) ? bot.owner.user.id : undefined;
  const limit = isJson(bot.workspace_limits) ? bot.workspace_limits.max_file_upload_size_in_bytes : undefined;
  return {
    id: typeof me?.id === "string" ? me.id : null,
    owner: typeof owner === "string" ? owner : null,
    largest: typeof limit === "number" ? limit : Infinity,
  };
}

/** The state in memory, and when it is stored. */
export interface Memory {
  current(): NotionState;
  /** Hands over a copy: what is stored doesn't change with the rows written after it. */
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
  let me: Promise<Me> | null = null;
  const known = (): Readonly<Record<string, KnownIn<N>>> =>
    memory.current()[name] as unknown as Readonly<Record<string, KnownIn<N>>>;
  /** In memory alone; `wrote` and the end store it. */
  const mark = (id: string, row: KnownIn<N> | null) => {
    const rows = known() as Record<string, KnownIn<N>>;
    if (row === null) delete rows[id];
    else rows[id] = row;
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
    /** Who the app is in this workspace, asked once and only where it matters. */
    me: () => (me ??= readMe(client)),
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
    /** The rows this device knows, held against those in Notion: one the student deleted there stays so. */
    async match(there: ReadonlyMap<string, Pick<RemoteRow, "page">>): Promise<void> {
      for (const [id, row] of Object.entries(known())) {
        const page = there.get(id)?.page;
        // Connected again: found, it goes on from what both sides agreed on; else nothing is known of it.
        if (row.page === undefined) mark(id, page === undefined ? null : { ...row, page });
        if (row.page == null || page === row.page) continue;
        // The list may not show a page made a moment ago.
        const found = await client.find(`pages/${row.page}`);
        const parent = found?.parent as Json | undefined;
        const here = parent?.data_source_id === undefined || parent.data_source_id === ref.source;
        if (found === null || found.in_trash === true || !here) mark(id, { ...row, page: null });
      }
    },
    /**
     * A row the app no longer has. A page as the app made it goes to Notion's trash; one with something of the student's (text
     * on it, a value in a column of their own, another title than `title`) stays, with `values` saying so.
     */
    async clear(page: string, title: string, values: Values | null): Promise<void> {
      const now = await client.find(`pages/${page}`);
      const blocks = now === null ? null : await client.find(`blocks/${page}/children?page_size=1`);
      if (now === null || blocks === null || now.in_trash === true) return;
      const empty = Array.isArray(blocks.results) && blocks.results.length === 0;
      if (empty && !hasOwnValues(now, names) && titleNow(now, names) === title)
        await client.send("PATCH", `pages/${page}`, { in_trash: true });
      else if (values !== null) await this.update(page, values);
      await wrote();
    },
  };
}
export type Part<N extends SourceName> = ReturnType<typeof partOf<N>>;
