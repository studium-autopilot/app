import { expect, it, vi } from "vitest";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);

import { watchScreenReader } from "./useScreenReader";

it("hears a screen reader turned on later, and nothing after it stopped", async () => {
  let heard: ((on: boolean) => void) | null = null;
  const told: boolean[] = [];
  const stop = watchScreenReader(
    {
      isScreenReaderEnabled: () => Promise.resolve(false),
      addEventListener: (_event, listener) => {
        heard = listener;
        return { remove: () => (heard = null) };
      },
    },
    (on) => told.push(on),
  );
  await Promise.resolve();
  expect(told).toEqual([false]);
  (heard as ((on: boolean) => void) | null)?.(true);
  expect(told).toEqual([false, true]);
  stop();
  expect(heard).toBeNull();
});
