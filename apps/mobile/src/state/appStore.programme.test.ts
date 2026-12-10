import { afterEach, describe, expect, it } from "vitest";
import { SUGGESTION_URL, type Clock } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("the student's programme", () => {
  it("switches the rules with the programme, asks for the track again, and keeps the choice", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    expect(store.getSnapshot().study.catalog.id).toBe("ecoba-po2023");

    await store.actions.updateProfile({ programme: "bsc-ie-po2023" });
    expect(store.getSnapshot().study.catalog.id).toBe("bsc-ie-po2023");
    expect(store.getSnapshot().study.profile).toMatchObject({ programme: "bsc-ie-po2023", track: "open", studyStart: "WS 2025/26" });
    await store.actions.updateProfile({ track: "doubleDegree" });

    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const again = createAppStore(env.deps(MONDAY));
    stores.push(again);
    await again.ready;
    expect(again.getSnapshot().study.catalog.id).toBe("bsc-ie-po2023");
    expect(again.getSnapshot().study.profile.track).toBe("doubleDegree");
  });

  it("sends a request with the app version, and reports offline where it can't post", async () => {
    const env = createTestEnvironment();
    const sent: { url: string; json: string }[] = [];
    const store = createAppStore({
      ...env.deps(MONDAY),
      postJson: async (url, json) => {
        sent.push({ url, json });
        return 201;
      },
    });
    stores.push(store);
    expect(await store.actions.sendSuggestion({ kind: "programme", programme: "M.A. Philosophie" })).toEqual({ kind: "sent" });
    expect(sent).toEqual([{ url: SUGGESTION_URL, json: JSON.stringify({ art: "studiengang", studiengang: "M.A. Philosophie", app: "test" }) }]);

    const offline = createAppStore(createTestEnvironment().deps(MONDAY));
    stores.push(offline);
    expect(await offline.actions.sendSuggestion({ kind: "feature", text: "Noten aus Alma" })).toEqual({ kind: "offline" });
  });

  it("sends nothing from the demo, whose world is invented", async () => {
    const env = createTestEnvironment();
    const sent: string[] = [];
    const store = createAppStore({ ...env.deps(MONDAY), autoRefresh: false, postJson: async (_url, json) => (sent.push(json), 201) });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "x");
    expect(await store.actions.sendSuggestion({ kind: "feature", text: "Test von App Review" })).toEqual({ kind: "sent" });
    expect(sent).toEqual([]);
  });
});
