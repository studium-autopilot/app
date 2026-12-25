import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { berlinToUtc, dashboardTiles, systemClock } from "@studium-autopilot/core";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { bundleGraph } from "./testing/bundleGraph";
import { until } from "./testing/until";

const opened = vi.hoisted(() => [] as string[]);
vi.mock("expo-sqlite", async () => (await import("./testing/memorySqlite")).memorySqlite((name) => opened.push(name)));
const { LOOK_DAYS, openLookDay } = await import("./lookDays");

const mobile = fileURLToPath(new URL("../..", import.meta.url));

describe("the days with invented data", () => {
  const sent: string[] = [];
  let open: AppStoreHandle | null = null;

  beforeEach(() => {
    opened.length = 0;
    sent.length = 0;
    const refuse = (address: unknown) => {
      sent.push(String(address));
      throw new Error("an example day reached the network");
    };
    vi.stubGlobal("fetch", refuse);
    vi.stubGlobal("XMLHttpRequest", refuse);
    vi.stubGlobal("WebSocket", refuse);
  });
  afterEach(async () => {
    await open?.close();
    open = null;
    vi.unstubAllGlobals();
  });

  it("leave the app's own store, files, Keychain and notifications as they were", async () => {
    const real = createTestEnvironment();
    const app = createAppStore(real.deps(systemClock));
    await app.ready;
    await app.actions.study.answerFirstStart({ programme: "po2021", firstName: "Alexandra" });
    await app.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await until(() => expect(app.getSnapshot().connections.refresh.running).toBe(false));
    const outside = () => ({
      files: readdirSync(real.root, { recursive: true, encoding: "utf8" })
        .filter((file) => statSync(join(real.root, file)).isFile())
        .sort()
        .map((file) => [file, readFileSync(join(real.root, file)).toString("base64")]),
      notifications: JSON.stringify(real.notifications),
    });
    const secrets = vi.spyOn(real.secrets, "set");
    const before = outside();
    const snapshot = app.getSnapshot();

    for (const day of [LOOK_DAYS[4], LOOK_DAYS[7]]) {
      if (!day) throw new Error("no such day");
      const { store, ready } = openLookDay(day);
      open = store;
      await ready;
      await store.actions.settings.setTodayLook("wandtafel");
      expect(store.getSnapshot().clock.now()).toBe(berlinToUtc(day.date, day.minute));
      await store.close();
      open = null;
    }

    expect(app.getSnapshot()).toBe(snapshot);
    expect(app.getSnapshot().settings.todayLook).toBeNull();
    expect(outside()).toEqual(before);
    expect(secrets).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
    expect(new Set(opened)).toEqual(new Set([":memory:"]));
    await app.close();
  }, 120_000);

  it("show the demo's student with classes, a deadline and documents, and a new one without a login", async () => {
    const [first] = LOOK_DAYS;
    const last = LOOK_DAYS[7];
    if (!first || !last) throw new Error("no days");
    const demo = openLookDay(first);
    open = demo.store;
    await demo.ready;
    const full = demo.store.getSnapshot();
    expect(full.timetable.sessions.length).toBeGreaterThan(0);
    expect(full.documents.newFiles.length).toBeGreaterThan(0);
    expect(full.timetableChanges.length).toBeGreaterThan(0);
    expect(dashboardTiles(full.study, first.date).nextDeadline).not.toBeNull();
    await demo.store.close();
    const fresh = openLookDay(last);
    open = fresh.store;
    await fresh.ready;
    expect(fresh.store.getSnapshot()).toMatchObject({ onboarded: true, connections: { uniLogin: { stored: false } } });
  }, 120_000);

  it("import nothing that stores, sends or notifies, from the stores down", () => {
    const { files } = bundleGraph(mobile, "src/state/lookDays.ts");
    const own = files.filter((file) => /^src\/(native|platform|state\/current|debug)/.test(file));
    expect(own.sort()).toMatchInlineSnapshot(`
      [
        "src/native/abortable.ts",
        "src/native/credentials.ts",
        "src/native/crypto.ts",
        "src/native/mirrorHttp.ts",
        "src/native/webCentral.ts",
        "src/native/webFiles.ts",
      ]
    `);
  });

  it("read the app's own store for the chosen design and colours alone, from their page down", () => {
    const { files, packages, users } = bundleGraph(mobile, "app/beispieltage.tsx");
    expect(files).not.toContain("src/state/current.ts");
    expect(files.filter((file) => /^src\/(native|platform)/.test(file)).sort()).toMatchInlineSnapshot(`
      [
        "src/native/abortable.ts",
        "src/native/credentials.ts",
        "src/native/crypto.ts",
        "src/native/desktopPlatform.ts",
        "src/native/installedRuntime.ts",
        "src/native/mirrorHttp.ts",
        "src/native/webCentral.ts",
        "src/native/webFiles.ts",
      ]
    `);
    expect(users("src/native/widgets.ts")).toEqual([]);
    expect(users("src/native/expoNotifier.ts")).toEqual([]);
    // expo-updates only says which runtime is installed (`installedRuntime.ts`).
    expect(packages.filter((name) => /^(expo|@expo|react-native)/.test(name)).sort()).toMatchInlineSnapshot(`
      [
        "@expo/ui/swift-ui",
        "@expo/ui/swift-ui/modifiers",
        "expo-crypto",
        "expo-font",
        "expo-haptics",
        "expo-router",
        "expo-router/react-navigation",
        "expo-sqlite",
        "expo-symbols",
        "expo-updates",
        "react-native",
        "react-native-safe-area-context",
      ]
    `);
  });
});
