/**
 * Who may touch the student's folder while it moves. Reading goes on all the time; a call that changes a file there waits until the move is
 * over, so none lands in the old place behind the copy; and for the moment the folder itself changes (`flip`) everything waits, so no call
 * starts in the old folder and ends in the new one.
 */
import type { MainFiles } from "./documents";

export interface Turns {
  read<T>(run: () => Promise<T>): Promise<T>;
  change<T>(run: () => Promise<T>): Promise<T>;
  /** One at a time. */
  move<T>(run: (flip: (apply: () => Promise<void>) => Promise<void>) => Promise<T>): Promise<T>;
}

/** A promise and what ends it. */
function pending(): { promise: Promise<void>; resolve: () => void } {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve: () => resolve() };
}

export function createTurns(): Turns {
  const running = new Set<Promise<unknown>>();
  let moving: Promise<unknown> | null = null;
  let flipping: Promise<unknown> | null = null;
  const track = <T>(run: () => Promise<T>): Promise<T> => {
    const call = run();
    running.add(call);
    const gone = () => void running.delete(call);
    call.then(gone, gone);
    return call;
  };
  return {
    async read(run) {
      while (flipping) await flipping;
      return track(run);
    },
    async change(run) {
      while (moving) await moving;
      return track(run);
    },
    async move(run) {
      while (moving) await moving;
      const over = pending();
      moving = over.promise;
      try {
        await Promise.allSettled(running);
        return await run(async (apply) => {
          const flipped = pending();
          flipping = flipped.promise;
          try {
            await Promise.allSettled(running);
            await apply();
          } finally {
            flipping = null;
            flipped.resolve();
          }
        });
      } finally {
        moving = null;
        over.resolve();
      }
    },
  };
}

const CHANGES: ReadonlySet<string> = new Set<keyof MainFiles>([
  "mkdir",
  "move",
  "adopt",
  "remove",
  "removeEmptyDirectory",
]);

/** The files with each call in its turn; a change under `tmp/` alone never waits for the student's folder. */
export function inTurn(files: MainFiles, turns: Turns): MainFiles {
  const wrapped = Object.entries(files).map(([name, run]) => {
    const call = run as (...args: unknown[]) => Promise<unknown>;
    return [
      name,
      (...args: unknown[]) => {
        const changes = CHANGES.has(name) && !args.every((path) => String(path).startsWith("tmp/"));
        return changes ? turns.change(() => call(...args)) : turns.read(() => call(...args));
      },
    ];
  });
  return Object.fromEntries(wrapped) as MainFiles;
}
