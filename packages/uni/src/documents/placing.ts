/**
 * A tap may load a file while a sync runs. Both change the documents' tree, their files and their rows, so they do it in one
 * queue and on one tree: with a tree each, the sync wouldn't know that the tapped file is on the device now. It would rename its
 * row but leave the file, and the next run would take the file for one the student deleted.
 */
import { createRunQueue, type RunQueue } from "../alma/session";
import type { DocumentStore } from "./store";
import { loadTree, type DocumentTree } from "./tree";

export interface Placing {
  /** Runs what changes the tree, the files or the rows, one piece after the other. Never called from inside a piece. */
  readonly local: RunQueue;
  /** The running sync's tree; null while none runs. */
  tree: DocumentTree | null;
}

export function createPlacing(): Placing {
  return { local: createRunQueue(), tree: null };
}

/** Runs `work` in the queue on the tree as it is at that moment: another piece may have changed it since the caller last looked. */
export function onTree<T>(
  placing: Placing,
  store: DocumentStore,
  work: (tree: DocumentTree) => Promise<T> | T,
): Promise<T> {
  return placing.local(async () => work(placing.tree ?? (await loadTree(store))));
}
