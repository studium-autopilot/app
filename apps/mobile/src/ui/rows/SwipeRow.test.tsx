import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi, testEnv } from "../testing/renderUi";

/** The slide's end, held back until a test lets it come. */
const slides = vi.hoisted(() => [] as (() => void)[]);
vi.mock("react-native", async () => {
  const { reactNative } = (await import("../testing/rnMocks")).rnMocks;
  const timing = () => ({ start: (then?: () => void) => void slides.push(() => then?.()) });
  return { ...reactNative, Animated: { ...reactNative.Animated, timing } };
});
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);

import { Txt } from "../primitives/Text";
import { SwipeRow, type SwipeAction } from "./SwipeRow";

type Move = { dx: number; dy: number };
type Handlers = Record<string, (event: null, move: Move) => unknown>;
beforeEach(() => void (slides.length = 0));

/** A row 377 points wide; `swipe` draws a finger across it as the system reports it. */
function row(actions: { right?: SwipeAction; left?: SwipeAction }) {
  const tree = renderUi(
    <SwipeRow {...actions}>
      <Txt>Eine Mail</Txt>
    </SwipeRow>,
  );
  const [outer] = tree.roots;
  const on = outer!.props as unknown as Handlers;
  (outer!.props.onLayout as (event: unknown) => void)({ nativeEvent: { layout: { width: 377 } } });
  return {
    tree,
    swipe(dx: number, dy = 0): boolean {
      const move = { dx, dy };
      on.onStartShouldSetPanResponderCapture!(null, { dx: 0, dy: 0 });
      if (!on.onMoveShouldSetPanResponder!(null, move)) return false;
      on.onPanResponderGrant!(null, move);
      on.onPanResponderMove!(null, move);
      on.onPanResponderRelease!(null, move);
      return true;
    },
  };
}
const action = (change: Partial<Omit<SwipeAction, "onSwipe">> = {}) => ({
  label: "Gelesen",
  icon: "envelope.open" as const,
  onSwipe: vi.fn(),
  ...change,
});

describe("SwipeRow", () => {
  it("shows its row, and leaves a tap and the list's scroll to them", () => {
    const right = action();
    const { tree, swipe } = row({ right });
    expect(tree.text()).toBe("Eine Mail");
    expect([swipe(4), swipe(30, 60)]).toEqual([false, false]);
    expect(right.onSwipe).not.toHaveBeenCalled();
  });

  it("runs the action of the side swiped to, once, with a tick in the finger", () => {
    const [right, left] = [action(), action({ label: "Markieren" })];
    const { swipe } = row({ right, left });
    expect(swipe(150)).toBe(true);
    expect([right.onSwipe, left.onSwipe].map((fn) => fn.mock.calls.length)).toEqual([1, 0]);
    expect(testEnv.haptics).toBe(1);
  });

  it("springs back from a short pull and does nothing", () => {
    const left = action();
    expect(row({ left }).swipe(-60)).toBe(true);
    expect(left.onSwipe).not.toHaveBeenCalled();
    expect(slides).toHaveLength(1);
  });

  it("lets a row that leaves slide out before it goes", () => {
    const left = action({ label: "Löschen", destructive: true, leaves: true });
    row({ left }).swipe(-150);
    expect(left.onSwipe).not.toHaveBeenCalled();
    slides.shift()!();
    expect(left.onSwipe).toHaveBeenCalledOnce();
  });

  it("doesn't follow a finger to a side with nothing behind it", () => {
    expect(row({ right: action() }).swipe(-150)).toBe(false);
  });
});
