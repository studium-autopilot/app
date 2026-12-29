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
  const list = ui.findByType("FlatList");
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

it("is as tall as the page in sight and keeps the neighbours from a screen reader", () => {
  const { ui } = pager(2);
  const pages = ui.findAllByType("View").filter((node) => node.style.width === WIDTH);
  expect(pages.map((node) => [node.style.height, node.props["aria-hidden"]])).toEqual([
    [110, true],
    [120, false],
    [130, true],
  ]);
});
