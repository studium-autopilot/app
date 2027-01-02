/**
 * A response body read that ends with its request's abort signal. expo/fetch on Android doesn't end a body read in flight when
 * the request is aborted (SDK 58's `ExpoFetchModule`), so a server that sends its head and then stalls would hold the read past
 * every time limit; this rejects at the abort instead, whatever the platform does with the read it leaves behind.
 */
export function untilAborted<T>(read: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    read.catch(() => undefined);
    return Promise.reject(new Error("aborted"));
  }
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(new Error("aborted"));
    signal.addEventListener("abort", stop, { once: true });
    read.then(
      (value) => (signal.removeEventListener("abort", stop), resolve(value)),
      (error: unknown) => (signal.removeEventListener("abort", stop), reject(error)),
    );
  });
}
