import { expect, it, vi } from "vitest";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("../../ui", () => ({ useLayout: () => ({ largeText: false }) }));

import { stageSize } from "./stageRoom";

it("leaves the question its room: a low iPad window gets a phone's stage, and the keyboard takes the stage where both don't fit", () => {
  expect(stageSize(1180, true, false)).toBe("tablet");
  expect(stageSize(600, true, false)).toBe("phone");
  expect(stageSize(852, false, false)).toBe("phone");
  expect(stageSize(1180, true, true)).toBe("tablet");
  expect(stageSize(834, true, true)).toBe("greeting");
  expect(stageSize(600, true, true)).toBe("none");
  expect(stageSize(667, false, true)).toBe("none");
});
