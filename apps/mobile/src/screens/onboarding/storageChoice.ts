import type { StorageRoot } from "../settings/storageText";

/** Where the documents go, picked on the login's page: the sign-in's first download must find the pick stored. */
export interface StorageChoice {
  pick(root: StorageRoot): void;
  /** Resolves once every pick so far is stored, the last one last; a failed write leaves the place as it was. */
  settled(): Promise<void>;
}

export function createStorageChoice(store: (root: StorageRoot) => Promise<unknown>): StorageChoice {
  let last: Promise<void> = Promise.resolve();
  return {
    pick(root) {
      last = last
        .then(() => store(root))
        .then(
          () => undefined,
          () => undefined,
        );
    },
    settled: () => last,
  };
}
