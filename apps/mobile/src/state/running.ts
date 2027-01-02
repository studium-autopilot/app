/** Work of one kind while it runs, for whatever has to wait for it. */
export interface Running {
  hold(run: Promise<unknown>): void;
  /** The work held last, settled without an error; null once it ended. */
  readonly now: Promise<unknown> | null;
}

export function running(): Running {
  let now: Promise<unknown> | null = null;
  return {
    hold(run) {
      const held: Promise<unknown> = run
        .catch(() => undefined)
        .finally(() => {
          if (now === held) now = null;
        });
      now = held;
    },
    get now() {
      return now;
    },
  };
}
