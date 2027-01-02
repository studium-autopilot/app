import { afterEach, beforeEach, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ covered: 0, listeners: new Map<string, (event?: unknown) => void>() }));
vi.mock("react", () => ({
  useRef: <T>(initial: T) => ({ current: initial }),
  useState: () => [0, (value: number) => void (phone.covered = value)],
  useEffect: (effect: () => unknown) => void effect(),
}));
vi.mock("react-native", () => ({
  Keyboard: {
    addListener: (name: string, run: () => void) => (phone.listeners.set(name, run), { remove: () => undefined }),
  },
}));
const { useKeyboardCover } = await import("./useKeyboardCover");

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A sheet 800 high that begins 50 below the window's top; `layout`'s `y` is its place in the parent, 0. */
function useSheet(y = 50) {
  const { view, measure } = useKeyboardCover();
  const frame = { y };
  view.current = {
    measureInWindow: (say: (x: number, y: number, w: number, h: number) => void) => say(0, frame.y, 400, 800),
  } as never;
  return { frame, measure };
}
const keyboardAt = (screenY: number) => phone.listeners.get("keyboardDidShow")?.({ endCoordinates: { screenY } });

it("counts from the window's top, not the sheet's (bug: the room was short by what lies above the sheet)", () => {
  useSheet();
  keyboardAt(550);
  expect(phone.covered).toBe(300);
  phone.listeners.get("keyboardDidHide")?.();
  expect(phone.covered).toBe(0);
});

it("measures again when the sheet moves with the keyboard up, and asks for no room above a keyboard it doesn't reach", () => {
  const { frame, measure } = useSheet(150);
  keyboardAt(550);
  expect(phone.covered).toBe(400);
  frame.y = 50;
  measure();
  expect(phone.covered).toBe(300);
  vi.advanceTimersByTime(300);
  keyboardAt(900);
  expect(phone.covered).toBe(0);
});

it("lets the scroll to the field end before it follows a keyboard that grows (bug: the password field stayed under it)", () => {
  useSheet();
  keyboardAt(550);
  vi.advanceTimersByTime(100);
  keyboardAt(500);
  expect(phone.covered).toBe(300);
  vi.advanceTimersByTime(199);
  expect(phone.covered).toBe(300);
  vi.advanceTimersByTime(1);
  expect(phone.covered).toBe(350);

  // One that goes meanwhile goes at once, and nothing follows.
  keyboardAt(450);
  phone.listeners.get("keyboardDidHide")?.();
  vi.advanceTimersByTime(1_000);
  expect(phone.covered).toBe(0);
});
