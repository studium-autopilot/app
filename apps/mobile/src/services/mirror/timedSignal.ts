/** A signal that aborts after `ms`, or when `also` does; `done` clears its timer. */
export function timedSignal(ms: number, also: AbortSignal): { signal: AbortSignal; done(): void } {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, Math.max(0, ms));
  if (also.aborted) abort();
  else also.addEventListener("abort", abort);
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      also.removeEventListener("abort", abort);
    },
  };
}
