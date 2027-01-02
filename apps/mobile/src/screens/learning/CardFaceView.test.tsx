import { describe, expect, it, vi } from "vitest";
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { faceText } from "./CardFaceView";

describe("a card in words, for a screen reader", () => {
  it("says a closed gap, and leaves dots in brackets the student wrote", () => {
    const cloze = (text: string) => faceText({ kind: "cloze", text, active: 1, extra: "" }, false);
    expect(cloze("Die {{c1::Bilanz}} […] zeigt")).toBe("Die Lücke […] zeigt");
    expect(cloze("Die {{c1::Bilanz::Übersicht}} zeigt")).toBe("Die [Übersicht] zeigt");
    expect(faceText({ kind: "text", prompt: "Wer sagt „[…]“?", answer: "Keynes" }, true)).toBe(
      "Wer sagt „[…]“?. Antwort: Keynes",
    );
  });
});
