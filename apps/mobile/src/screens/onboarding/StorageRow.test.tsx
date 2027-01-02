import { afterEach, expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
let pc = false;
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => pc }));

import type { FolderPick } from "./FolderStep";
import { desktopFolderRow } from "../settings/storageText";
import { StorageRow } from "./StorageRow";

const row = (locked: boolean) =>
  renderUi(<StorageRow value="icloud" locked={locked} folder={null} onChange={() => undefined} />).findAllByType(
    "Pressable",
  );

afterEach(() => void (pc = false));

it("takes no other place while the sign-in runs, whose first download goes where the row says", () => {
  expect(row(false).some((node) => node.props.onPress && !node.props.disabled)).toBe(true);
  expect(row(true).some((node) => node.props.onPress && !node.props.disabled)).toBe(false);
});

it("opens the folder dialog on Windows, but not while the sign-in runs or the documents move", () => {
  pc = true;
  const pick = vi.fn(async () => undefined);
  const folder = (moving: boolean): FolderPick => ({
    state: {
      kind: "ready",
      uri: "file:///D:/Uni/Studium%20Autopilot#1",
      name: "D:\\Uni\\Studium Autopilot",
      ...(moving ? { moving } : {}),
    },
    problem: null,
    pick,
  });
  const press = (locked: boolean, moving: boolean) => {
    const row = <StorageRow value="device" locked={locked} folder={folder(moving)} onChange={() => undefined} />;
    const { onPress } = renderUi(row).findAllByType("Pressable")[0]?.props ?? {};
    if (typeof onPress === "function") onPress();
  };
  press(true, false);
  press(false, true);
  expect(pick).not.toHaveBeenCalled();
  press(false, false);
  expect(pick).toHaveBeenCalledOnce();
});

it("tells a student whose files are only in the cloud to go online, not to close files", () => {
  const state = { kind: "ready", uri: "file:///D:/x#1", name: "D:\\OneDrive\\Studium Autopilot" } as const;
  const { detail, warn } = desktopFolderRow(state, "cloud");
  expect(warn).toBe(true);
  expect(detail).toContain("nur in der Cloud");
  expect(detail).toContain("Verbinde dich mit dem Internet");
  expect(detail).not.toContain("Schließ");
});
