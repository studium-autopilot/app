import { bundledCatalog, moduleScale, MODULE_STATUSES, type Exam, type ModuleState } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { cleanText, press, renderUi, testEnv, textOf } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

import { moduleHeadline } from "./moduleHeadline";
import { ModuleStanding } from "./ModuleStanding";

const TODAY = "2026-11-16";
const CHANGE = { pathname: "/modulstatus", params: { code: "B110" } };
const exam = {
  date: "2027-01-30",
  startMinute: 600,
  sitting: "main",
  open: true,
  event: { id: "exam-b110", endMinute: 660 },
} as unknown as Exam;

const standing = (state: ModuleState | undefined, shown: Exam | null = null, gradeLacks = false) =>
  renderUi(
    <ModuleStanding
      code="B110"
      state={state}
      headline={moduleHeadline(state, shown, true, true)}
      exam={shown}
      examExpected
      today={TODAY}
      scale={moduleScale(bundledCatalog("ecoba-po2023"), "B110")}
      gradeLacks={gradeLacks}
      refused={null}
    />,
  );

describe("ModuleStanding", () => {
  it("keeps the exam's day and time out of the status's line on a phone, where the button broke the time in two", () => {
    const tree = standing({ code: "B110", status: "registered", attempt: 2 }, exam);
    const row = tree.all().find((node) => node.style.flexDirection === "row" && /angemeldet/.test(textOf(node)));
    expect(cleanText(textOf(row!))).toBe("Prüfung in 75 Tagenangemeldet");
    expect(tree.text()).toContain("Sa 30.01., 10:00–11:00 · 2. Versuch");
  });

  it("shows every status as a button that opens the change", () => {
    for (const status of MODULE_STATUSES) {
      const tree = standing({ code: "B110", status });
      const button = tree.all().find((node) => /^Status .+, ändern$/.test(String(node.props.accessibilityLabel)));
      expect(button?.props.accessibilityRole, status).toBe("button");
      press(button!);
      expect(testEnv.pushed, status).toEqual([CHANGE]);
    }
  });

  it("opens the change from the grade, and from the place where a passed module's grade is still missing", () => {
    press(standing({ code: "B110", status: "passed", grade: 2.3 }).findByLabel("Note 2,3, ändern"));
    expect(testEnv.pushed).toEqual([CHANGE]);
    press(standing({ code: "B110", status: "passed" }, null, true).findByLabel("Note eintragen"));
    expect(testEnv.pushed).toEqual([CHANGE]);
  });

  it("still opens the exam from the exam's line", () => {
    const tree = standing({ code: "B110", status: "running" }, exam);
    const line = tree.all().find((node) => String(node.props.accessibilityLabel).startsWith("Prüfung in 75 Tagen"));
    press(line!);
    expect(JSON.stringify(testEnv.pushed)).toContain("exam-b110");
  });
});
