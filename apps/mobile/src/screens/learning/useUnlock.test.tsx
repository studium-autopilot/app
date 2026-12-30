import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("expo-haptics", () => ({
  NotificationFeedbackType: { Success: "success" },
  notificationAsync: async () => undefined,
}));
const seen = vi.hoisted(() => ({ toasts: [] as string[], ended: 0, setUpPlan: async (): Promise<unknown> => ({}) }));
vi.mock("../../ui", () => ({ useToast: () => (toast: { text: string }) => void seen.toasts.push(toast.text) }));
vi.mock("../../state/store", () => ({ useActions: () => ({ learning: { setUpPlan: () => seen.setUpPlan() } }) }));
vi.mock("./useHandoff", () => ({ useHandoff: () => ({ end: () => void (seen.ended += 1) }) }));

import { useUnlock } from "./useUnlock";

/** The hook's `unlock`, as a page holds it. */
function unlockOf() {
  let held: ReturnType<typeof useUnlock>["unlock"] | null = null;
  function Page() {
    held = useUnlock().unlock;
    return null;
  }
  renderUi(<Page />);
  return held!;
}

it("says when the plan couldn't be written, keeps the assistant's turn and can be tried again", async () => {
  const unlock = unlockOf();
  seen.setUpPlan = () => Promise.reject(new Error("disk full"));
  expect(await unlock({ modules: [] })).toBe(false);
  expect(seen.toasts).toEqual(["Der Lernplan ließ sich nicht speichern. Versuch es noch einmal."]);
  expect(seen.ended).toBe(0);
  seen.setUpPlan = async () => ({});
  expect(await unlock({ modules: [] })).toBe(true);
  expect([seen.toasts.length, seen.ended]).toEqual([1, 1]);
});
