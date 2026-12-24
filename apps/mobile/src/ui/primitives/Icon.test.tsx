import { expect, it, vi } from "vitest";
import { renderUi } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);

import { Icon } from "./Icon";
import { SafariEnd } from "./SafariEnd";

/** iOS names a symbol after its picture ("iTunes U"), and every row said it before its own words. */
it("keeps a symbol's own name from screen readers, on iOS and Android", () => {
  expect(renderUi(<Icon name="graduationcap" />).findByType("Icon").props).toMatchObject({
    accessibilityElementsHidden: true,
    importantForAccessibility: "no-hide-descendants",
  });
});

it("still says that a row leaves the app, which only its symbol shows", () => {
  expect(() => renderUi(<SafariEnd />).findByLabel("öffnet den Browser")).not.toThrow();
});
