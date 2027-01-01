/**
 * One sync with the student's Notion, part by part. Each part first reads what is there, takes in what the student did, then
 * writes only what changed in the app since both sides last agreed. So a title, a colour or a note the student gives a row stays;
 * a row they delete stays deleted; and a page with something written in it is never thrown away. It may stop anywhere: the next
 * one finds what is there by the key in each row and goes on. A part whose database the student deleted is switched off.
 */
import { notionClient, NotionStop, type StopReason } from "./client";
import { SOURCES } from "./model";
import { partOf, type Memory, type NotionSyncDeps } from "./part";
import type { NotionState, SourceRef } from "./state";
import { currentNames, ensureSource } from "./structure";
import { syncEntries } from "./syncEntries";
import { syncFiles } from "./syncFiles";
import { syncTasks } from "./syncTasks";

export type SyncEnd =
  | { kind: "done"; state: NotionState }
  | { kind: "stopped"; reason: StopReason; code: string | null; state: NotionState };

const copyOf = (state: NotionState): NotionState => ({
  ...state,
  entries: { ...state.entries },
  tasks: { ...state.tasks },
  files: { ...state.files },
});

export async function syncNotion(deps: NotionSyncDeps, stored: NotionState): Promise<SyncEnd> {
  // This sync's own, changed in place: a copy for each row would take seconds with a few thousand.
  let state = copyOf(stored);
  const memory: Memory = {
    current: () => state,
    keep(next = {}) {
      state = { ...state, ...next };
      return deps.keep(copyOf(state));
    },
  };
  const client = notionClient(deps);
  try {
    for (const name of SOURCES) {
      if (!deps.parts.includes(name)) continue;
      const known = state.sources[name];
      // One made just now holds no rows, whatever is known from a database before it.
      const keepSource = (ref: SourceRef) =>
        memory.keep({ sources: { ...state.sources, [name]: ref }, ...(ref.ready || known ? {} : { [name]: {} }) });
      // Asked before the views are finished: a database deleted right after it was made isn't there to finish.
      let names = known === undefined ? null : await currentNames(client, known);
      if (known !== undefined && names === null) {
        const { [name]: _gone, ...sources } = state.sources;
        const without = { ...state, sources, [name]: {} };
        await deps.gone(name, without);
        state = without;
        continue;
      }
      const ref = await ensureSource(client, known, name, deps.words, keepSource);
      names ??= await currentNames(client, ref);
      if (names === null) throw new NotionStop("later");
      if (name === "tasks") await syncTasks(partOf(name, client, ref, names, deps, memory));
      else if (name === "entries") await syncEntries(partOf(name, client, ref, names, deps, memory));
      else await syncFiles(partOf(name, client, ref, names, deps, memory));
      await memory.keep();
    }
    return { kind: "done", state };
  } catch (error) {
    if (!(error instanceof NotionStop)) throw error;
    await deps.keep(state);
    return { kind: "stopped", reason: error.reason, code: error.code, state };
  }
}
