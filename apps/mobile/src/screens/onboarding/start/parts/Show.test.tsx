import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-reanimated", async () => ({
  default: { View: (await import("../../../../ui/testing/rnMocks")).rnMocks.reactNative.View },
  Easing: { out: () => undefined, quad: undefined },
  ReduceMotion: { Never: "never" },
  useAnimatedStyle: () => ({}),
  useSharedValue: (value: number) => ({ value }),
  withDelay: (_: number, to: number) => to,
  withSpring: (to: number) => to,
  withTiming: (to: number) => to,
}));

import { Text } from "react-native";
import { Show } from "./Show";

/** What the page's outermost view says of itself. */
const page = (on: boolean) => {
  const tree = renderUi(
    <Show on={on} early still={false}>
      <Text>Studiengang suchen</Text>
    </Show>,
  );
  expect(tree.text()).toContain("Studiengang suchen");
  return tree.all().find((node) => node.props.inert !== undefined)?.props;
};

describe("a page made before it is shown", () => {
  it("is there, but neither a screen reader nor the Tab key gets to it", () => {
    expect(page(false)).toMatchObject({ "aria-hidden": true, inert: true });
  });

  it("is open to both once it is shown", () => {
    expect(page(true)).toMatchObject({ "aria-hidden": false, inert: false });
  });
});
