import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { CENTRAL_BASE_URL, CENTRAL_FILE_NAMES, ectsSummary, type Clock, type WidgetSnapshot } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createCredentials } from "../native/credentials";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };
const CENTRAL_DIR = fileURLToPath(new URL("../../../../packages/demo/data/central-v1/", import.meta.url));

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** Live mode with the central data served byte for byte from the snapshot, so checksums and sizes are real. */
function liveStore(env: TestEnvironment, requests: string[] = []): AppStoreHandle {
  const store = createAppStore({
    ...env.deps(MONDAY),
    centralGet: async (url) => {
      requests.push(url);
      const name = url.slice(CENTRAL_BASE_URL.length).split("?")[0] ?? "";
      return { status: 200, bytes: new Uint8Array(await readFile(join(CENTRAL_DIR, name))) };
    },
  });
  stores.push(store);
  return store;
}

describe("app store actions", () => {
  it("fetches the central data with real checksums, once per run, and only what changed", async () => {
    const env = createTestEnvironment();
    const requests: string[] = [];
    const store = liveStore(env, requests);
    await store.actions.completeOnboarding({ studyStart: "WS 2025/26", track: "economics" });
    await Promise.all([store.actions.refresh(), store.actions.refresh()]);
    expect(requests).toHaveLength(1 + CENTRAL_FILE_NAMES.length);
    expect(requests[0]).toMatch(/manifest\.json\?t=\d+$/);
    expect(requests.slice(1).every((url) => /\.json\?v=[0-9a-f]{8}$/.test(url))).toBe(true);
    const snap = store.getSnapshot();
    expect(snap.connections.central.state).toBe("current");
    expect(snap.connections.uniLogin.state).toBe("none");
    expect(snap.study.events.every((e) => e.source === "central")).toBe(true);
    expect(snap.study.calendar.examPeriods.length).toBeGreaterThan(0);
    await store.actions.refresh();
    expect(requests).toHaveLength(2 + CENTRAL_FILE_NAMES.length);
    expect(env.errors).toEqual([]);
  });

  it("refuses demo mode on top of real data, and keeps going offline", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    await store.actions.addTodo({ text: "Bibliotheksausweis verlängern" });
    await store.actions.refresh();
    expect(store.getSnapshot().connections.refresh.problem).toBe("offline");
    expect(store.getSnapshot().connections.central.state).toBe("failed");
    expect(await store.actions.saveUniLogin("demo", "x")).toBe("rejected");
    expect(store.getSnapshot().demo).toBe(false);
    // The live transport is offline: the login can't be verified and nothing is stored.
    expect(await store.actions.saveUniLogin("zxabc01", "secret")).toBe("offline");
    expect(store.getSnapshot().connections.uniLogin.state).toBe("none");
    expect(await env.secrets.get("uni.password")).toBeNull();
  });

  it("keeps the demo student's profile when the first start finishes after a demo login", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    // The first start's login sheet: "demo", then the sheet closes and completes the first start with its own answers.
    expect(await store.actions.saveUniLogin("demo", "x")).toBe("demo");
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    expect(store.getSnapshot().study.profile).toMatchObject({ studyStart: "WS 2025/26", track: "economics" });
  });

  it("enters demo mode after a first start without a login", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    // "Später" in the first start: only the first-start answers exist, which the demo student replaces.
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    expect(await store.actions.saveUniLogin("demo", "x")).toBe("demo");
    expect(store.getSnapshot()).toMatchObject({ demo: true, study: { profile: { studyStart: "WS 2025/26", track: "economics" } } });
  });

  it("enters demo mode again after a reinstall, although the Keychain kept the last demo login", async () => {
    // The simulator screenshot runs: uninstall and install keep the Keychain, and `-saDemo 1` signs in to the demo again.
    const env = createTestEnvironment();
    const first = createAppStore(env.deps(MONDAY));
    expect(await first.actions.saveUniLogin("demo", "demo")).toBe("demo");
    await first.close();
    await rm(env.root, { recursive: true, force: true });
    await mkdir(env.root);
    expect(await env.secrets.get("uni.username")).toBe("demo");
    const second = createAppStore(env.deps(MONDAY));
    stores.push(second);
    expect(await second.actions.saveUniLogin("demo", "demo")).toBe("demo");
    expect(second.getSnapshot()).toMatchObject({ onboarded: true, demo: true });
  });

  it("takes the reminders and widget dates of the signed-out data with it", async () => {
    const env = createTestEnvironment();
    await env.notifications.notifier.request();
    const widgets: WidgetSnapshot[] = [];
    const store = createAppStore({ ...env.deps(MONDAY), widgets: (snapshot) => void widgets.push(snapshot) });
    stores.push(store);
    await store.actions.saveUniLogin("demo", "demo");
    await store.actions.refresh();
    expect(env.notifications.scheduled.length).toBeGreaterThan(0);
    expect(widgets.at(-1)?.due.length).toBeGreaterThan(0);
    await store.actions.removeUniLogin();
    expect(env.notifications.scheduled).toEqual([]);
    expect(widgets.at(-1)).toMatchObject({ due: [] });
    expect(widgets.at(-1)?.weeks.every((week) => week.sessions.length === 0)).toBe(true);
  });

  it("shows notifications off until iOS was asked, and the first tap on the switch asks", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.ready;
    expect(store.getSnapshot().connections.notifications).toBe("undetermined");
    await store.actions.saveUniLogin("demo", "demo");
    await store.actions.refresh();
    // Demo mode never asks by itself, so nothing is planned: the switch must not read "on".
    expect(env.notifications.requests()).toBe(0);
    expect(env.notifications.scheduled).toEqual([]);
    expect(store.getSnapshot().connections.notifications).toBe("undetermined");
    await store.actions.setNotifications(true);
    expect(env.notifications.requests()).toBe(1);
    expect(store.getSnapshot().connections.notifications).toBe("on");
    expect(env.notifications.scheduled.length).toBeGreaterThan(0);
  });

  it("signs out a login the university rejected", async () => {
    const env = createTestEnvironment();
    await createAppStore({ ...env.deps(MONDAY), autoRefresh: false }).close();
    await createCredentials(env.secrets).save("zxabc01", "changed-elsewhere");
    // The fake university's IdP rejects every user name but "demo", as the real one rejects a password changed elsewhere.
    const store = createAppStore({ ...env.deps(MONDAY), transport: createDemoTransport({ clock: MONDAY }), autoRefresh: false });
    stores.push(store);
    await store.actions.refresh();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "rejected", stored: true });
    await store.actions.removeUniLogin();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ state: "none", stored: false });
    expect(await env.secrets.get("uni.password")).toBeNull();
  });

  it("leaves demo mode back to the first start, with its files and Keychain entries gone", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.saveUniLogin("demo", "demo");
    await store.actions.refresh();
    const [moduleFolder = "", ...others] = await readdir(join(env.root, "Documents"));
    expect(others.length).toBeGreaterThan(0);
    // The app's folder is the student's too: their own files and the folder holding one stay.
    await writeFile(join(env.root, "Documents", "Lebenslauf.pdf"), "own file");
    await writeFile(join(env.root, "Documents", moduleFolder, "Mitschrift.pdf"), "own notes");
    await store.actions.removeUniLogin();
    const snap = store.getSnapshot();
    expect(snap).toMatchObject({ onboarded: false, demo: false, todos: [] });
    expect(snap.documents.modules).toEqual([]);
    expect(snap.learning.decks).toEqual([]);
    expect(snap.study.events).toEqual([]);
    expect(snap.connections.uniLogin.state).toBe("none");
    expect(await env.secrets.get("uni.username")).toBeNull();
    expect((await readdir(join(env.root, "Documents"))).sort()).toEqual(["Lebenslauf.pdf", moduleFolder].sort());
    expect(await readdir(join(env.root, "Documents", moduleFolder))).toEqual(["Mitschrift.pdf"]);
  });

  it("imports cards with a preview, keeps ids on a second import, and edits notes", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "economics" });
    const deckId = await store.actions.addDeck({ title: "Statistik", moduleCode: "S110" });
    const text = "# Kapitel 1\n\nMittelwert :: Summe durch Anzahl\nMedian ::: mittlerer Wert\n\nkein Separator hier";
    const preview = await store.actions.previewImport(deckId, text);
    expect(preview).toMatchObject({ added: 2, updated: 0, unchanged: 0 });
    expect(preview.warnings).toEqual([{ line: 6, reason: "ignoredText" }]);
    await preview.apply();
    const deck = () => store.getSnapshot().learning.decks.find((d) => d.deck.id === deckId);
    // Three cards; the reversed note's two are siblings, so one of them waits for tomorrow.
    expect(deck()).toMatchObject({ cardCount: 3, newCount: 2 });
    const again = await store.actions.previewImport(deckId, text);
    expect(again).toMatchObject({ added: 0, unchanged: 2 });
    const tsv = await store.actions.previewImport(deckId, "#separator:tab\nVarianz\tmittlere quadratische Abweichung\n");
    expect(tsv.added).toBe(1);
    const [first] = store.getSnapshot().learning.notes(deckId);
    if (!first) throw new Error("no note");
    await store.actions.updateNote(first.id, { kind: "basic", front: first.front, back: "Summe / n" });
    expect(store.getSnapshot().learning.notes(deckId).find((n) => n.id === first.id)?.back).toBe("Summe / n");
    await store.actions.deleteNote(first.id);
    expect(deck()?.cardCount).toBe(2);
  });

  it("keeps own courses with their grade and block; passed SQ courses count towards the ECTS while SQ100 is open", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "economics" });
    const earned = (s: AppStoreHandle) => ectsSummary(s.getSnapshot().study, "2026-11-09").earned;
    const id = await store.actions.saveOwnCourse(null, { title: " Spanisch A1 ", ects: 3, passed: false });
    expect(store.getSnapshot().study.courses).toEqual([{ id, title: "Spanisch A1", ects: 3, passed: false }]);
    expect(earned(store)).toBe(0);
    await store.actions.saveOwnCourse(id, { title: "Spanisch A1", ects: 3, passed: true });
    expect(earned(store)).toBe(3);
    const graded = await store.actions.saveOwnCourse(null, { title: "Französisch B2", ects: 6, passed: true, grade: 1.7, block: "keySkills" });

    await store.close();
    stores.splice(stores.indexOf(store), 1);
    const again = createAppStore(env.deps(MONDAY));
    stores.push(again);
    await again.ready;
    expect([...again.getSnapshot().study.courses].sort((a, b) => a.title.localeCompare(b.title))).toEqual([
      { id: graded, title: "Französisch B2", ects: 6, passed: true, grade: 1.7, block: "keySkills" },
      { id, title: "Spanisch A1", ects: 3, passed: true },
    ]);
    await again.actions.deleteOwnCourse(id);
    await again.actions.deleteOwnCourse(graded);
    expect(again.getSnapshot().study.courses).toEqual([]);
  });

  it("keeps own events, notes, hidden series and the notification switch", async () => {
    const env = createTestEnvironment();
    const store = createAppStore(env.deps(MONDAY));
    stores.push(store);
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "economics" });
    const id = await store.actions.addOwnEvent({ title: "Abgabe Hausarbeit", category: "deadline", start: "2026-11-20", startMinute: 720, note: "zwei Kopien" });
    expect(id).toMatch(/^own:/);
    await store.actions.setSeriesHidden("central:x", true);
    await store.actions.setNotifications(false);
    let snap = store.getSnapshot();
    expect(snap.study.events.find((e) => e.id === id)).toMatchObject({ source: "own", startMinute: 720 });
    expect(snap.study.eventStates.find((s) => s.eventId === id)?.note).toBe("zwei Kopien");
    expect(snap.timetable.hiddenSeries?.has("central:x")).toBe(true);
    expect(snap.connections.notifications).toBe("off");
    expect(env.notifications.scheduled).toEqual([]);
    await store.actions.setNotifications(true);
    expect(store.getSnapshot().connections.notifications).toBe("on");
    expect(env.notifications.scheduled.some((n) => n.body.startsWith("Abgabe Hausarbeit"))).toBe(true);
    await store.actions.deleteOwnEvent(id);
    snap = store.getSnapshot();
    expect(snap.study.events.some((e) => e.id === id)).toBe(false);
  });
});
