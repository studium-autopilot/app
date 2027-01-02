import { expect, it } from "vitest";
import { focusOffset } from "./focusOffset";

it("brings a group below the status bar, not behind it", () => {
  const [group, statusBar] = [900, 24];
  const onScreen = group - focusOffset(group, statusBar);
  expect(onScreen).toBeGreaterThan(statusBar);
  expect(focusOffset(group, 0)).toBe(group - 16);
});

it("leaves a page at its top whose group stands there", () => {
  expect(focusOffset(40, 62)).toBe(0);
});
