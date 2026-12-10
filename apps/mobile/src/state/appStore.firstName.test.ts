import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const EVENING: Clock = { now: () => Date.UTC(2026, 10, 11, 18, 15) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("the student's first name", () => {
  it("keeps the name typed in Einstellungen across a restart, and forgets it when cleared", async () => {
    const env = createTestEnvironment();
    const reopen = async () => {
      const store = createAppStore(env.deps(EVENING));
      stores.push(store);
      await store.ready;
      return store;
    };
    const first = await reopen();
    await first.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "economics" });
    expect(first.getSnapshot().study.profile.firstName).toBeUndefined();
    await first.actions.updateProfile({ firstName: "Philip" });
    expect(first.getSnapshot().study.profile.firstName).toBe("Philip");

    await first.close();
    stores.splice(stores.indexOf(first), 1);
    const second = await reopen();
    expect(second.getSnapshot().study.profile.firstName).toBe("Philip");
    await second.actions.updateProfile({ firstName: undefined });

    await second.close();
    stores.splice(stores.indexOf(second), 1);
    const third = await reopen();
    expect(third.getSnapshot().study.profile.firstName).toBeUndefined();
  });
});
