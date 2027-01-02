import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../ui/testing/renderUi";

const calls: string[] = [];
const place = { inView: true, over: true };

vi.mock("react-native", async () => (await import("../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("expo-router", () => ({
  router: {
    canDismiss: () => place.over,
    dismissAll: () => void calls.push("dismissAll"),
    replace: (to: string) => void calls.push(`replace ${to}`),
  },
  useFocusEffect: (effect: () => void) => place.inView && effect(),
}));
vi.mock("@studium-autopilot/core", () => ({ isOtherProgramme: () => true }));
vi.mock("../state/store", () => ({ useSnapshotSelector: (select: (s: object) => unknown) => select({ study: {} }) }));

import { programmePage } from "./ProgrammePage";

const Page = programmePage(() => null);

describe("a page of a programme the app doesn't have", () => {
  beforeEach(() => void (calls.length = 0));

  it("leads back to the Heute under it, and never puts a second one over it", () => {
    Object.assign(place, { inView: true, over: true });
    renderUi(<Page />);
    expect(calls).toEqual(["dismissAll"]);
  });

  it("becomes Heute where nothing lies under it", () => {
    Object.assign(place, { inView: true, over: false });
    renderUi(<Page />);
    expect(calls).toEqual(["replace /"]);
  });

  it("leaves the page over it alone", () => {
    Object.assign(place, { inView: false, over: true });
    renderUi(<Page />);
    expect(calls).toEqual([]);
  });
});
