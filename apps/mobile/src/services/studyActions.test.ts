import { afterEach, describe, expect, it } from "vitest";
import { correctedKey, publishedCalendar, type Clock } from "@studium-autopilot/core";
import { loadUserState } from "../data/userRepo";
import { createTestEnvironment } from "./testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { openRuntime } from "./openRuntime";
import { chooseGroup } from "./studyActions";
import { closeRuntime } from "./sync/testing/hookedRuntime";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function store(): AppStoreHandle {
  const handle = createAppStore(createTestEnvironment().deps(MONDAY));
  stores.push(handle);
  return handle;
}

describe("setModuleState transactional grade compatibility", () => {
  it("clears an incompatible stored grade on a status-only transition (German grades and Jura points)", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2024/25", track: "open" });

    // German scale: failed (5.0) -> passed clears 5.0; passed (1.7) -> failed clears 1.7.
    await app.actions.study.setModuleState("B110", { status: "failed", grade: 5.0 });
    expect(app.getSnapshot().study.modules.find((m) => m.code === "B110")).toMatchObject({
      status: "failed",
      grade: 5.0,
    });
    await app.actions.study.setModuleState("B110", { status: "passed" });
    expect(app.getSnapshot().study.modules.find((m) => m.code === "B110")?.grade).toBeUndefined();

    await app.actions.study.setModuleState("B110", { status: "passed", grade: 1.7 });
    await app.actions.study.setModuleState("B110", { status: "failed" });
    expect(app.getSnapshot().study.modules.find((m) => m.code === "B110")?.grade).toBeUndefined();

    // Points scale (0..18, pass >= 4): failed (3) -> passed clears 3.
    await app.actions.study.updateProfile({ programme: "nf-rechtswissenschaft-po2020" });
    await app.actions.study.setModuleState("JURNF-A", { status: "failed", grade: 3 });
    await app.actions.study.setModuleState("JURNF-A", { status: "passed" });
    expect(app.getSnapshot().study.modules.find((m) => m.code === "JURNF-A")?.grade).toBeUndefined();
  });

  it("preserves a compatible live stored grade on a status-only transition, while explicit grade clearing still clears it", async () => {
    const app = store();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2024/25", track: "open" });

    // Live record holds a compatible passing grade (e.g. committed by sync before a status-only write runs).
    await app.actions.study.setModuleState("B110", { status: "open", grade: 2.0 });
    await app.actions.study.setModuleState("B110", { status: "passed" });
    expect(app.getSnapshot().study.modules.find((m) => m.code === "B110")).toMatchObject({
      status: "passed",
      grade: 2.0,
    });

    // Explicit clear from the grade field still clears the stored grade.
    await app.actions.study.setModuleState("B110", { grade: undefined });
    expect(app.getSnapshot().study.modules.find((m) => m.code === "B110")?.grade).toBeUndefined();
  });
});

it("stores a group with the one of ILIAS it corrects, keeps choices made at once, and forgets both together", async () => {
  const rt = await openRuntime(createTestEnvironment().deps(MONDAY), publishedCalendar(), () => undefined);
  try {
    const both = async (expected: Record<string, string>) => {
      expect(Object.fromEntries(rt.user.groupChoices)).toEqual(expected);
      expect(Object.fromEntries((await loadUserState(rt.db)).groupChoices)).toEqual(expected);
    };
    await Promise.all([chooseGroup(rt, "x", "x2", "x1"), chooseGroup(rt, "y", "y1", null)]);
    await both({ x: "x2", [correctedKey("x")]: "x1", y: "y1" });
    // A device that doesn't know ILIAS's group.
    await chooseGroup(rt, "x", "x3", null);
    await both({ x: "x3", [correctedKey("x")]: "x1", y: "y1" });
    await chooseGroup(rt, "x", null, null);
    await both({ y: "y1" });
  } finally {
    await closeRuntime(rt);
  }
});
