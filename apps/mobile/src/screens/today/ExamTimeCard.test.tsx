import {
  bundledCatalog,
  type Exam,
  type ModuleState,
  type ProgrammeCatalog,
  type StudyEvent,
} from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";
import { PALETTES } from "../../ui/tokens";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));

const snapshot = vi.hoisted(() => ({
  value: {} as {
    study: { catalog: ProgrammeCatalog; modules: readonly ModuleState[]; courses: readonly []; calendar: readonly [] };
    plan: { modules: readonly [] };
    learning: { decks: readonly [] };
    colours: ReadonlyMap<string, string>;
  },
}));

vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useSnapshotSelector: <T,>(select: (s: typeof snapshot.value) => T) => select(snapshot.value),
}));
vi.mock("../dates/useOpenExam", () => ({ useOpenExam: () => () => undefined }));
vi.mock("../model/modules", () => ({
  moduleLabel: (_catalog: ProgrammeCatalog, code: string) => code,
  useModuleColour: () => () => "#336699",
}));

import { ExamTimeCard } from "./ExamTimeCard";
import { examTime } from "./examTime";

function makeExam(code: string, date: string): Exam {
  const event = { id: `${code}-${date}`, title: `Klausur ${code}`, start: date } as StudyEvent;
  return {
    event,
    moduleCode: code,
    date,
    sitting: "main",
    interimTest: false,
    estimated: false,
    done: false,
    open: true,
  };
}

function attemptToneColour(catalog: ProgrammeCatalog, code: string): unknown {
  snapshot.value = {
    study: { catalog, modules: [{ code, status: "running", attempt: 2 }], courses: [], calendar: [] },
    plan: { modules: [] },
    learning: { decks: [] },
    colours: new Map(),
  };
  const today = "2027-02-01";
  const time = examTime({ kind: "lectureFree" }, [makeExam(code, "2027-02-06")], today, false);
  if (!time) throw new Error("expected ExamTime");
  const tree = renderUi(<ExamTimeCard time={time} today={today} accessory={null} />);
  const node = tree
    .findAllByType("Text")
    .find((n) => n.children.some((c) => typeof c === "string" && cleanText(c).includes("2. Versuch")));
  if (!node) throw new Error("expected '2. Versuch' text node");
  return node.style.color;
}

describe("ExamTimeCard", () => {
  it("passes ordinance maxAttempts into examPills so a 2-attempt ordinance warns on the 2nd attempt while a 3-attempt one stays neutral", () => {
    expect(attemptToneColour(bundledCatalog("nf-rechtswissenschaft-po2020"), "JURNF-A")).toBe(
      PALETTES.obsidianLight.warn,
    );
    expect(attemptToneColour(bundledCatalog("ecoba-po2023"), "B110")).toBe(PALETTES.obsidianLight.muted);
  });
});
