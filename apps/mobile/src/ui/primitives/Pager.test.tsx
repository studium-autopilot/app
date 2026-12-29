import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { renderUi } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);

import { Txt } from "./Text";
import { Pager } from "./Pager";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const WIDTH = 300;
function pager(index = 1) {
  const onIndex = vi.fn();
  const ui = renderUi(
    <Pager
      count={4}
      index={index}
      onIndex={onIndex}
      width={WIDTH}
      heightOf={(page) => 100 + page * 10}
      renderPage={(page) => <Txt>{`Seite ${page}`}</Txt>}
    />,
  );
  const list = ui.findByType("ScrollView");
  const at = (x: number) => ({ nativeEvent: { contentOffset: { x } } });
  const call = (name: string, x = 0) => (list.props[name] as (e: unknown) => void)(at(x));
  return { ui, onIndex, call };
}

it("turns once a swipe has come to rest, not while the finger is down", () => {
  const { onIndex, call } = pager();
  call("onScrollBeginDrag");
  call("onScroll", 2 * WIDTH);
  vi.runAllTimers();
  expect(onIndex).not.toHaveBeenCalled();
  call("onScrollEndDrag", 1.6 * WIDTH);
  call("onScroll", 2 * WIDTH);
  vi.runAllTimers();
  expect(onIndex.mock.calls).toEqual([[2]]);
});

it("stays silent where the swipe falls back, and never leaves its pages", () => {
  const back = pager();
  back.call("onScrollEndDrag", 1.2 * WIDTH);
  vi.runAllTimers();
  expect(back.onIndex).not.toHaveBeenCalled();
  const end = pager();
  end.call("onScrollEndDrag", 9 * WIDTH);
  vi.runAllTimers();
  expect(end.onIndex.mock.calls).toEqual([[3]]);
});

it("gives every page its place, draws the neighbours and leaves a screen reader the one in sight", () => {
  const { ui } = pager(3);
  const places = ui.findAllByType("View").filter((node) => node.style.width === WIDTH);
  expect(places.map((node) => [node.style.height, node.children.length, node.props["aria-hidden"]])).toEqual([
    // An empty place, not a spacer over several pages: a browser would snap to that (see `Pages`).
    [100, 0, true],
    [110, 0, true],
    [120, 1, true],
    [130, 1, false],
  ]);
  expect(ui.findByType("ScrollView").props.contentOffset).toEqual({ x: 3 * WIDTH, y: 0 });
});
