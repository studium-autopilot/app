// The demo student's reminders on Saturday 23.01.2027, a week before the exams begin: S100 is registered (second attempt), the
// other modules run, so only S100's "Prüfung in einer Woche" names the last day to withdraw (Prüfungen U3, P005).
import { afterEach, describe, expect, it } from "vitest";
import { berlinToUtc, type Clock } from "@studium-autopilot/core";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { createTestEnvironment } from "./testing/nodeDeps";

const SATURDAY: Clock = { now: () => berlinToUtc("2027-01-23", 600) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

describe("the demo student's planned reminders on 23.01.2027", () => {
  it("name the last day to withdraw only on the registered module's week reminder", async () => {
    const env = createTestEnvironment();
    await env.notifications.notifier.request();
    const store = createAppStore({ ...env.deps(SATURDAY), autoRefresh: false });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "demo");
    await store.actions.refresh();

    const weeks = env.notifications.scheduled.filter((n) => n.id.startsWith("exam-week|"));
    const naming = weeks.filter((n) => n.body.includes("abmelden bis"));
    expect(naming.length).toBe(1);
    expect(naming[0]?.body).toMatch(/S100.* · abmelden bis (heute|morgen|[A-Z][a-z] \d\d\.\d\d\.)$/);
    expect(weeks.length).toBeGreaterThan(naming.length);
  });
});
