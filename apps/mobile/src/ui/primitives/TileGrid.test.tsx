import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../testing/renderUi";
import { Txt } from "./Text";
import { TileGrid } from "./TileGrid";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);

describe("TileGrid", () => {
  it("makes the tiles of a row equally tall, whatever each says", () => {
    const tree = renderUi(
      <TileGrid columns={3} weights={[1.6, 1, 1]}>
        <Txt>Eins</Txt>
        <Txt>{"Zwei\nZeilen"}</Txt>
        <Txt>Drei</Txt>
      </TileGrid>,
      { width: 1366, height: 1024 },
    );
    const row = tree.findAllByType("View").find((view) => view.style.flexDirection === "row");
    expect(row?.children).toHaveLength(3);
    expect(row?.style.alignItems).toBe("stretch");
  });
});
