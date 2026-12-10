import { describe, expect, it } from "vitest";
import { migrate, MIGRATIONS, NewerDatabaseError } from "../data/migrations";
import { openNodeDb } from "../data/testing/nodeDb";
import { createCredentials } from "../native/credentials";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore } from "./appStore";

const MONDAY = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

describe("opening the database", () => {
  it("reports a database that only a newer app can read", async () => {
    const env = createTestEnvironment();
    // An over-the-air update ran a breaking migration, then the app went back to an older bundle.
    const newer = openNodeDb(env.dbPath);
    await migrate(newer, [...MIGRATIONS, { sql: "CREATE TABLE replacement (x INTEGER);", breaksOlder: true }]);
    await newer.close();
    const store = createAppStore(env.deps(MONDAY));
    await expect(store.ready).rejects.toBeInstanceOf(NewerDatabaseError);
    expect(store.getSnapshot()).toMatchObject({ ready: false, failed: "newer-data" });
  });

  it("forgets a Uni-Login the Keychain kept after the app was deleted", async () => {
    const env = createTestEnvironment();
    // The Keychain outlives the app; the database went with it.
    await createCredentials(env.secrets).save("old-user", "old-password");
    const store = createAppStore({ ...env.deps(MONDAY), autoRefresh: false });
    await store.ready;
    expect(store.getSnapshot().connections.uniLogin.state).toBe("none");
    expect(await createCredentials(env.secrets).password()).toBeNull();
    await store.close();
  });

  it("keeps the Uni-Login of the database it already has", async () => {
    const env = createTestEnvironment();
    const first = createAppStore({ ...env.deps(MONDAY), autoRefresh: false });
    await first.ready;
    await first.close();
    await createCredentials(env.secrets).save("user", "password");
    const second = createAppStore({ ...env.deps(MONDAY), autoRefresh: false });
    await second.ready;
    expect(second.getSnapshot().connections.uniLogin).toMatchObject({ state: "verified", userName: "user" });
    await second.close();
  });

  it("reports any other failure as storage", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps(MONDAY), openDb: async () => Promise.reject(new Error("disk I/O error")) });
    await expect(store.ready).rejects.toThrow("disk I/O error");
    expect(store.getSnapshot()).toMatchObject({ ready: false, failed: "storage" });
    expect(env.errors).toHaveLength(1);
  });
});
