import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("./ArrivalCover", () => ({ Cover: () => null }));

const seen = vi.hoisted(() => ({ actions: null as unknown, trial: null as unknown }));
const store = vi.hoisted(() => {
  const snapshot = {
    ready: true,
    onboarded: false,
    settings: { colourSet: "standard" },
    connections: { uniLogin: { userName: null } },
  };
  return { getSnapshot: () => snapshot, subscribe: () => () => undefined, actions: {}, close: async () => undefined };
});
vi.mock("../../state/firstStartTrial", () => ({ createFirstStartTrial: () => store }));
vi.mock("./OnboardingScreen", async () => {
  const { useContext } = await import("react");
  const { useActions } = await import("../../state/store");
  const { LoginTrialContext } = await import("../settings/loginTrial");
  return {
    OnboardingScreen: () => {
      seen.actions = useActions();
      seen.trial = useContext(LoginTrialContext);
      return null;
    },
  };
});

import { FirstStartTrialScreen } from "./FirstStartTrialScreen";

it("gives the first start the trial's store, not the app's, and fields iOS saves no password from", () => {
  renderUi(<FirstStartTrialScreen />);
  expect(seen.actions).toBe(store.actions);
  expect(seen.trial).toBe(true);
});
