import { afterEach, describe, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { DemoScenarios } from "@studium-autopilot/demo";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

// The web harness's scenarios on top of the demo (`AppStoreDeps.demoScenarios`, docs/demo.md › Scenarios).
const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 16, 13, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

async function demo(scenarios?: DemoScenarios) {
  const env = createTestEnvironment();
  const store = createAppStore({ ...env.deps(MONDAY), ...(scenarios ? { demoScenarios: scenarios } : {}) });
  stores.push(store);
  await store.ready;
  await store.actions.saveUniLogin("demo", "x");
  return { store, env };
}

describe("the central data's scenarios", () => {
  it("apply only once the demo student synced: the first refresh is current, the next one paused", async () => {
    const { store, env } = await demo({ central: "paused" });
    await store.actions.refresh();
    expect(store.getSnapshot().connections.central.state).toBe("current");
    await store.actions.refresh();
    expect(store.getSnapshot().connections.central.state).toBe("paused");
    expect(store.getSnapshot().connections.refresh.problem).toBeNull();
    expect(env.errors).toEqual([]);
  });

  it("stale keeps the data and its time and is no refresh problem", async () => {
    const { store } = await demo({ central: "stale" });
    await store.actions.refresh();
    const checkedAt = store.getSnapshot().connections.central.checkedAt;
    await store.actions.refresh();
    expect(store.getSnapshot().connections.central).toMatchObject({ state: "stale", checkedAt });
    expect(store.getSnapshot().connections.refresh.problem).toBeNull();
  });

  it("stay current without a scenario", async () => {
    const { store } = await demo();
    await store.actions.refresh();
    await store.actions.refresh();
    expect(store.getSnapshot().connections.central.state).toBe("current");
  });
});

describe("the Studierendenwerk's scenarios", () => {
  it("give the page's problems: unavailable, unrecognised, or a plan with skipped entries", async () => {
    for (const [mensa, expected] of [
      ["down", { problem: "unavailable", fetchedAt: null, days: [] }],
      ["broken", { problem: "unrecognised", fetchedAt: null, days: [] }],
      ["partial", { problem: null, skipped: 2 }],
    ] as const) {
      const { store } = await demo({ mensa });
      await store.actions.loadMensa("morgenstelle", true);
      expect(store.getSnapshot().mensa.plans.morgenstelle, mensa).toMatchObject(expected);
    }
  });
});

describe("the Postfach's scenarios", () => {
  it("reach the demo mailbox: empty has no mail, fails refuses to send", async () => {
    const empty = await (await demo({ mail: "empty" })).store.actions.mailAccess();
    if (empty.kind !== "ready") throw new Error(empty.kind);
    const inbox = await empty.mailbox.list("inbox", { count: 50 });
    expect(inbox.kind === "ok" && inbox.value.total).toBe(0);
    const fails = await (await demo({ mail: "fails" })).store.actions.mailAccess();
    if (fails.kind !== "ready") throw new Error(fails.kind);
    const sent = await fails.mailbox.send({
      from: { name: null, address: "alex.beispiel@student.example.org" }, to: [{ name: null, address: "a@example.org" }], cc: [], bcc: [],
      subject: "", text: "", inReplyTo: null, references: [], attachments: [],
    });
    expect(sent).toEqual({ kind: "refused", code: "554" });
  });
});
