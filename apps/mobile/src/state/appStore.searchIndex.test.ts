/**
 * The passes that read PDFs for the search, in the whole store: signing out waits for a running one, so each has to end whatever
 * the rows say, a PDF whose reading failed gets another try at the next start, and a pass in the background holds no later one up.
 */
import { afterEach, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { openNodeDb } from "../data/testing/nodeDb";
import type { AppStoreDeps } from "../services/runtime";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

async function started(deps: AppStoreDeps): Promise<AppStoreHandle> {
  const store = createAppStore({ ...deps, autoRefresh: false });
  stores.push(store);
  await store.ready;
  return store;
}

it("signs out although a PDF on the device has no path (bug: it waited for a search pass that never ended)", async () => {
  const env = createTestEnvironment();
  // Files load, none is read for the search: as in the background.
  const background = await started({ ...env.deps(MONDAY), inForeground: () => false });
  await background.actions.account.saveUniLogin("demo", "egal");
  await background.actions.account.refresh();
  await stores.pop()?.close();

  const db = openNodeDb(env.dbPath);
  const pdf = await db.get<{ id: string; folder: string }>(
    `SELECT id, json_extract(data, '$.parentId') AS folder FROM doc_document
     WHERE json_extract(data, '$.extension') = 'pdf' AND json_extract(data, '$.sha256') IS NOT NULL LIMIT 1`,
  );
  if (!pdf) throw new Error("fixture: no PDF on the device");
  await db.run("UPDATE doc_container SET data = json_set(data, '$.parentId', id) WHERE id = ?", [pdf.folder]);
  await db.close();

  // The bug's loop asks this before each pass and never lets a timer run, so the limit is here and not the test's time.
  const LIMIT = 300;
  let asked = 0;
  const store = await started({ ...env.deps(MONDAY), inForeground: () => ++asked < LIMIT });
  await store.actions.documents.downloadDocument(pdf.id);
  await store.actions.account.removeUniLogin();
  expect(asked).toBeLessThan(LIMIT);
  expect(store.getSnapshot().connections.uniLogin.userName).toBeNull();
});

it("finds a word in a PDF at the next start when its reading failed (bug: not until the file changed)", async () => {
  const env = createTestEnvironment();
  const found = async (store: AppStoreHandle) => {
    const result = await store.actions.documents.searchDocuments("gewinnfunktion");
    if (result.kind !== "ok") return expect.fail(result.kind);
    expect(result.unindexed).toBe(0);
    return result.hits.length;
  };
  const failing = await started({ ...env.deps(MONDAY), pageTexts: () => Promise.reject(new Error("crashed")) });
  await failing.actions.account.saveUniLogin("demo", "egal");
  await failing.actions.account.refresh();
  expect(await until(() => found(failing))).toBe(0);
  await stores.pop()?.close();

  const next = await started(env.deps(MONDAY));
  await next.actions.account.refresh();
  // `close` waits for the pass, so this one needs no long wait to see that nothing came.
  await next.close();
  stores.pop();
  expect(await found(await started(env.deps(MONDAY)))).toBeGreaterThan(0);
});

it("finds a word after a refresh that ended in the background (bug: no PDF was read until the next start)", async () => {
  const env = createTestEnvironment();
  let foreground = false;
  const store = await started({ ...env.deps(MONDAY), inForeground: () => foreground });
  await store.actions.account.saveUniLogin("demo", "egal");
  await store.actions.account.refresh();
  foreground = true;
  await store.actions.account.refresh();
  const found = async () => {
    const result = await store.actions.documents.searchDocuments("gewinnfunktion");
    if (result.kind !== "ok") return expect.fail(result.kind);
    expect(result.unindexed).toBe(0);
    return result.hits.length;
  };
  expect(await until(found)).toBeGreaterThan(0);
});
