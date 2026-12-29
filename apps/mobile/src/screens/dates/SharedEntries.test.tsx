import { expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

const opened: string[] = [];
vi.mock("react-native", async () => {
  const { rnMocks } = await import("../../ui/testing/rnMocks");
  return { ...rnMocks.reactNative, Linking: { openURL: async (url: string) => void opened.push(url) } };
});
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { event } from "../../services/testing/planData";
import { SharedEntries } from "./SharedEntries";

it("shows each subject's own text and opens each subject's own page", () => {
  const entry = (subject: string, info: string, page: string) => ({
    subject,
    event: event({
      ...{ id: `central:${subject}`, source: "central", title: subject, category: "deadline", start: "2026-12-07" },
      ...{ info, sourceUrl: `https://uni-tuebingen.de/${page}/` },
    }),
  });
  const tree = renderUi(
    <SharedEntries
      entries={[
        entry("Kunstgeschichte", "Das Institut nennt denselben Zeitraum.", "kunst"),
        entry("Sport", "Für den 11.01. endet sie am 10.01.", "sport"),
      ]}
    />,
  );
  const text = cleanText(tree.text());
  expect(text).toMatch(/Kunstgeschichte.*Das Institut nennt denselben Zeitraum\..*Sport.*endet sie am 10\.01\./s);
  const buttons = tree.findAllByRole("button");
  expect(buttons.map((button) => button.props.accessibilityLabel)).toEqual([
    "Quelle öffnen, Kunstgeschichte",
    "Quelle öffnen, Sport",
  ]);
  for (const button of buttons) (button.props.onPress as () => void)();
  expect(opened).toEqual(["https://uni-tuebingen.de/kunst/", "https://uni-tuebingen.de/sport/"]);
});
