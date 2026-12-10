import { afterEach, describe, expect, it } from "vitest";
import { dashboardTiles, OTHER_PROGRAMME, studyProgress, SUGGESTION_URL, type Clock } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

const MONDAY: Clock = { now: () => Date.UTC(2026, 11, 7, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** A receiver that answers `status`, or no connection while `status` is null; it keeps every body that reached it. */
function receiver() {
  const box = { status: 201 as number | null, sent: [] as string[] };
  const postJson = async (url: string, json: string) => {
    expect(url).toBe(SUGGESTION_URL);
    if (box.status === null) throw new Error("offline");
    box.sent.push(json);
    return box.status;
  };
  return { box, postJson };
}

const PSYCHOLOGY = JSON.stringify({ art: "studiengang", studiengang: "B.Sc. Psychologie", app: "test" });

describe("a programme the app doesn't have yet", () => {
  it("keeps the request without a connection and sends it once with the next refresh, also after a restart", async () => {
    const env = createTestEnvironment();
    const { box, postJson } = receiver();
    box.status = null;
    const store = createAppStore({ ...env.deps(MONDAY), postJson });
    stores.push(store);
    await store.actions.updateProfile({ programme: OTHER_PROGRAMME });
    await store.actions.askForProgramme("  B.Sc.   Psychologie ");
    expect(box.sent).toEqual([]);
    expect(store.getSnapshot().settings.programmeRequest).toEqual({ programme: "B.Sc. Psychologie", sent: false });

    await store.close();
    stores.splice(stores.indexOf(store), 1);
    box.status = 201;
    const again = createAppStore({ ...env.deps(MONDAY), postJson });
    stores.push(again);
    await again.ready;
    await again.actions.refresh("central");
    await until(() => expect(again.getSnapshot().settings.programmeRequest).toEqual({ programme: "B.Sc. Psychologie", sent: true }));
    expect(box.sent).toEqual([PSYCHOLOGY]);

    // Sent is sent: neither another refresh nor the same name again asks twice.
    await again.actions.refresh("central");
    await again.actions.askForProgramme("B.Sc. Psychologie");
    expect(box.sent).toEqual([PSYCHOLOGY]);
  });

  it("waits on the receiver's limit and a server error, and gives up on a refusal", async () => {
    const env = createTestEnvironment();
    const { box, postJson } = receiver();
    const store = createAppStore({ ...env.deps(MONDAY), postJson });
    stores.push(store);
    box.status = 429;
    await store.actions.askForProgramme("B.Sc. Psychologie");
    box.status = 503;
    await store.actions.refresh("central");
    await until(() => expect(box.sent).toHaveLength(2));
    expect(store.getSnapshot().settings.programmeRequest?.sent).toBe(false);
    box.status = 400;
    await store.actions.refresh("central");
    await until(() => expect(store.getSnapshot().settings.programmeRequest?.sent).toBe(true));
    await store.actions.refresh("central");
    expect(box.sent).toHaveLength(3);
  });

  it("asks nothing for an empty or too long name, and nothing in demo mode", async () => {
    const env = createTestEnvironment();
    const { box, postJson } = receiver();
    const store = createAppStore({ ...env.deps(MONDAY), postJson });
    stores.push(store);
    await store.actions.askForProgramme("   ");
    await store.actions.askForProgramme("x".repeat(81));
    expect(store.getSnapshot().settings.programmeRequest).toBeNull();

    expect(await store.actions.saveUniLogin("demo", "egal")).toBe("demo");
    await store.actions.askForProgramme("B.Sc. Psychologie");
    await store.actions.refresh("central");
    expect(box.sent).toEqual([]);
  });

  it("runs on an empty catalog: no modules, no ECTS to earn, Heute's tiles and the Studienverlauf still work out", async () => {
    const store = createAppStore(createTestEnvironment().deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await store.actions.updateProfile({ programme: OTHER_PROGRAMME, targetGrade: 1.7 });
    const { study } = store.getSnapshot();
    expect(study.catalog.id).toBe(OTHER_PROGRAMME);
    expect(study.catalog.modules).toEqual([]);
    const today = "2026-12-07";
    expect(() => studyProgress(study, today)).not.toThrow();
    expect(dashboardTiles(study, today).ects.total).toBe(0);
  });
});
