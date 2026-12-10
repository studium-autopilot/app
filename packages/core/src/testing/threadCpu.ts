/**
 * Test support, imported only by tests: the CPU time this thread spends in `run`. A test that bounds a computation's speed counts
 * it rather than the wall clock, which on a busy machine also counts the time other processes had the CPU (1.12.2026: 1.5 s on
 * the wall clock for about 250 ms of work). Node's `process.threadCpuUsage`, reached as `text.test.ts` reaches `TextEncoder`: the
 * tests run in Node, the package is typed without it.
 */
type Usage = { user: number; system: number };

const node = (globalThis as unknown as { process: { threadCpuUsage(previous?: Usage): Usage } }).process;

/** `run`'s result and the milliseconds of CPU time this thread spent in it. */
export function threadCpu<T>(run: () => T): { result: T; ms: number } {
  const started = node.threadCpuUsage();
  const result = run();
  const used = node.threadCpuUsage(started);
  return { result, ms: (used.user + used.system) / 1_000 };
}
