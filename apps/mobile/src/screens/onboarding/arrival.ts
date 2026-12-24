/** What the arrival needs from the first start. */
export interface Start {
  /** The Vorname as typed; "" without one. */
  name: string;
}

/**
 * Kept outside the first start: the demo's sign-in sets the student up, and its screen is gone before its login answers. Set as the
 * student presses Verbinden or Später, so data restored from another device brings no arrival.
 */
let started: Start | null = null;

export const noteStart = (name: string): void => {
  started = { name };
};

/** The start that just ended, once. */
export function takeStart(): Start | null {
  const taken = started;
  started = null;
  return taken;
}
