import type { Skia as SkiaApi } from "@shopify/react-native-skia";

/**
 * Paints are set anew while a picture is drawn, and the pen holds the shape being made: two threads that draw at once need their own
 * of each, or the app ends. What only lies there, as pictures and faces do, is shared.
 */
export function ownPaints<T>(of: T, api: typeof SkiaApi): T {
  if (typeof of !== "object" || of === null) return of;
  if ("setAlphaf" in of && "copy" in of) return (of as unknown as { copy: () => T }).copy();
  if ("addPoly" in of && "detach" in of) return api.PathBuilder.Make() as unknown as T;
  if (Object.getPrototypeOf(of) !== Object.prototype) return of;
  return Object.fromEntries(Object.entries(of).map(([key, value]) => [key, ownPaints(value, api)])) as T;
}
