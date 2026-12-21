/**
 * A body read whole, for a bucket that can't take the platform's stream as it is: the fake's memory, and the Worker's R2 where
 * workerd's `FixedLengthStream` is missing (Node, in tests). It keeps the rules R2 keeps behind that stream and the claim's
 * abort: exactly `length` bytes, ended within the time given, or nothing.
 */

/** The body's bytes when exactly `length` arrived within `withinMs` (real time); else null, the rest of the stream cancelled. */
export async function readExactly(body: unknown, length: number, withinMs: number): Promise<Uint8Array | null> {
  if (body instanceof Uint8Array) return body.length === length ? body : null;
  const reader = (body as ReadableStream<Uint8Array>).getReader();
  const out = new Uint8Array(length);
  let at = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // setTimeout takes at most 2^31 - 1 ms; a longer wait would fire at once.
  const late = new Promise<"late">(
    (resolve) => (timer = setTimeout(() => resolve("late"), Math.min(Math.max(0, withinMs), 2 ** 31 - 1))),
  );
  try {
    for (;;) {
      const next = await Promise.race([reader.read(), late]);
      if (next === "late") return null;
      if (next.done) return at === length ? out : null;
      if (at + next.value.length > length) return null;
      out.set(next.value, at);
      at += next.value.length;
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => undefined);
  }
}
