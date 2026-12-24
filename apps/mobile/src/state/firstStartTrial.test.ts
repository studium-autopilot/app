import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, berlinToday, systemClock } from "@studium-autopilot/core";
import { createCredentials } from "../native/credentials";
import { arrivalOver, openTrialStart } from "../runtime/arrival";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

const opened = vi.hoisted(() => [] as { name: string; options: unknown; directory: unknown }[]);
vi.mock("expo-sqlite", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  return {
    openDatabaseAsync: async (name: string, options: unknown, directory: unknown) => {
      opened.push({ name, options, directory });
      const database = new DatabaseSync(name);
      return {
        execAsync: async (sql: string) => database.exec(sql),
        runAsync: async (sql: string, params: never[]) => ({
          changes: Number(database.prepare(sql).run(...params).changes),
        }),
        getAllAsync: async (sql: string, params: never[]) => database.prepare(sql).all(...params),
        getFirstAsync: async (sql: string, params: never[]) => database.prepare(sql).get(...params) ?? null,
        closeAsync: async () => database.close(),
      };
    },
  };
});
const { createFirstStartTrial, firstStartTrialDeps } = await import("./firstStartTrial");

const mobile = fileURLToPath(new URL("../..", import.meta.url));

describe("the first start's test row", () => {
  const sent: string[] = [];
  let trial: AppStoreHandle | null = null;

  beforeEach(() => {
    opened.length = 0;
    sent.length = 0;
    const refuse = (address: unknown) => {
      sent.push(String(address));
      throw new Error("the trial reached the network");
    };
    vi.stubGlobal("fetch", refuse);
    vi.stubGlobal("XMLHttpRequest", refuse);
    vi.stubGlobal("WebSocket", refuse);
  });
  afterEach(async () => {
    await trial?.close();
    trial = null;
    vi.unstubAllGlobals();
  });

  it("runs from the welcome to the arrival, with any login, and leaves the app's own store, files, Keychain and notifications as they were", async () => {
    const real = createTestEnvironment();
    const app = createAppStore(real.deps(systemClock));
    await app.ready;
    await app.actions.study.answerFirstStart({ programme: "po2021", firstName: "Alexandra" });
    await app.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await until(() => expect(app.getSnapshot().connections.refresh.running).toBe(false));
    const contents = () =>
      readdirSync(real.root, { recursive: true, encoding: "utf8" })
        .filter((file) => statSync(join(real.root, file)).isFile())
        .sort()
        .map((file) => [file, readFileSync(join(real.root, file)).toString("base64")]);
    const outside = () => ({
      files: contents(),
      notifications: JSON.stringify(real.notifications),
      questions: real.notifications.requests(),
      login: app.getSnapshot().connections.uniLogin,
      name: app.getSnapshot().study.profile.firstName,
    });
    const secrets = vi.spyOn(real.secrets, "set");
    const before = outside();
    const snapshot = app.getSnapshot();

    trial = createFirstStartTrial();
    await trial.ready;
    expect(trial.getSnapshot()).toMatchObject({ ready: true, onboarded: false });
    const { study, account, settings } = trial.actions;
    await account.refresh("central");
    expect(trial.getSnapshot().interests.groups.length).toBeGreaterThan(0);
    await study.answerFirstStart({ programme: "po2021" });
    await study.answerFirstStart({ firstName: "Kim" });
    await study.answerFirstStart({ targetGrade: 1.7 });
    await study.askForProgramme("Physik");
    await settings.setDocumentStorage("icloud");
    expect(await account.saveUniLogin("zxabc01", "geheim")).toBe("verified");
    await study.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    await until(() => expect(trial?.getSnapshot().study.profile.firstName).toBe("Kim"));
    expect(trial.getSnapshot().onboarded).toBe(true);
    expect(trial.getSnapshot().connections.uniLogin.userName).toBe("zxabc01");

    expect(app.getSnapshot()).toBe(snapshot);
    expect(outside()).toEqual(before);
    expect(secrets).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
    expect(opened).toEqual([
      { name: ":memory:", options: { useNewConnection: true }, directory: undefined },
      { name: ":memory:", options: { useNewConnection: true }, directory: undefined },
    ]);
    await app.close();
  }, 120_000);

  it("lets the app's own question about notifications wait until the row is left", async () => {
    const real = createTestEnvironment();
    const app = createAppStore({ ...real.deps(systemClock), questionMayCome: arrivalOver });
    await app.ready;
    const leave = openTrialStart();
    await app.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
    await app.actions.study.addOwnEvent({
      title: "Klausur",
      category: "exam",
      start: addDays(berlinToday(systemClock), 30),
    });
    await app.actions.account.refresh();
    trial = createFirstStartTrial();
    await trial.actions.study.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    expect(app.getSnapshot().connections.notifications).toBe("undetermined");
    expect(real.notifications.requests()).toBe(0);
    leave();
    await until(() => expect(real.notifications.requests()).toBe(1));
    await app.close();
  }, 120_000);

  it("begins empty every time", async () => {
    trial = createFirstStartTrial();
    await trial.actions.study.answerFirstStart({ programme: "po2021", firstName: "Kim" });
    await trial.actions.study.completeOnboarding({ studyStart: "WS 2026/27", track: "open" });
    await trial.close();
    trial = createFirstStartTrial();
    await trial.ready;
    expect(trial.getSnapshot().onboarded).toBe(false);
    expect(trial.getSnapshot().study.profile.firstName).toBeUndefined();
  }, 120_000);

  it("keeps no typed password, not even in memory", async () => {
    const { secrets } = firstStartTrialDeps();
    await createCredentials(secrets).save("zxabc01", "geheim");
    expect(await createCredentials(secrets).userName()).toBe("zxabc01");
    expect(await createCredentials(secrets).password()).toBe("demo");
  });

  it("has none of the ways out a device's store has", () => {
    expect(Object.keys(firstStartTrialDeps()).sort()).toEqual(
      [
        "appVersion",
        "centralGet",
        "clock",
        "files",
        "inForeground",
        "notifier",
        "openDb",
        "openSearchDb",
        "random",
        "secrets",
        "sha256",
        "transport",
        "utf8",
      ].sort(),
    );
  });

  it("imports nothing that stores, sends or notifies, from its route down", () => {
    const { files, packages, named } = graph(join(mobile, "app/erster-start.tsx"));
    const own = files.filter((file) => /^src\/(native|platform|data|state\/current|debug)/.test(file));
    expect(own.sort()).toMatchInlineSnapshot(`
      [
        "src/data/db.ts",
        "src/data/deviceRepo.ts",
        "src/data/deviceTypes.ts",
        "src/data/documentRepo.ts",
        "src/data/documentRepoTypes.ts",
        "src/data/learningEventsRepo.ts",
        "src/data/learningRepo.ts",
        "src/data/memoryDb.ts",
        "src/data/migrations.ts",
        "src/data/profileRow.ts",
        "src/data/referenceRepo.ts",
        "src/data/rowShapes.ts",
        "src/data/searchIndex.ts",
        "src/data/stamp.ts",
        "src/data/userRepo.ts",
        "src/data/userRows.ts",
        "src/native/abortable.ts",
        "src/native/credentials.ts",
        "src/native/crypto.ts",
        "src/native/desktopPlatform.ts",
        "src/native/documentFiles.ts",
        "src/native/folderChoice.ts",
        "src/native/mirrorHttp.ts",
        "src/native/webCentral.ts",
        "src/native/webFiles.ts",
      ]
    `);
    // Of the two that could reach a disk or a server, it takes a constant (is there a folder?) and the sender the store has no
    // address for (`mirror` is not among its dependencies above).
    expect(named("src/native/documentFiles.ts")).toEqual(["src/screens/settings/UniLoginForm.tsx: studentFolder"]);
    expect(packages.filter((name) => /^(expo|@expo|react-native)/.test(name)).sort()).toMatchInlineSnapshot(`
      [
        "@expo/ui/swift-ui",
        "@expo/ui/swift-ui/modifiers",
        "expo",
        "expo-crypto",
        "expo-font",
        "expo-haptics",
        "expo-router",
        "expo-router/react-navigation",
        "expo-sqlite",
        "expo-symbols",
        "react-native",
        "react-native-safe-area-context",
      ]
    `);
  });
});

/** Every module the bundler takes in from `entry` on iOS, type-only imports left out, and the packages they name. */
function graph(entry: string) {
  const files = new Set<string>();
  const packages = new Set<string>();
  const uses: { from: string; to: string; names: string }[] = [];
  const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
  const visit = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    if (!/\.tsx?$/.test(file)) return;
    const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const from =
      /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?"([^"]+)"|\b(?:require|import)\(\s*"([^"]+)"/g;
    for (const [whole, a, b] of text.matchAll(from)) {
      const name = a ?? b ?? "";
      const named = /\{([^}]*)\}/.exec(whole)?.[1];
      // `import { type A, type B }` brings nothing in.
      if (
        named?.trim() &&
        !/^\s*(import|export)\s+\w/.test(whole) &&
        named.split(",").every((n) => /^\s*(type\s|$)/.test(n))
      )
        continue;
      if (!name.startsWith(".")) {
        packages.add(name);
        continue;
      }
      const base = join(dirname(file), name);
      const found = [".ios.tsx", ".ios.ts", ".tsx", ".ts", "/index.ts", "/index.tsx", ""]
        .map((end) => base + end)
        .find(isFile);
      if (!found) throw new Error(`${relative(mobile, file)}: ${name} not found`);
      uses.push({ from: file, to: found, names: named?.trim() ?? "*" });
      visit(found);
    }
  };
  visit(entry);
  const short = (file: string) => relative(mobile, file).replaceAll("\\", "/");
  return {
    files: [...files].map(short),
    packages: [...packages],
    named: (file: string) => uses.filter((u) => short(u.to) === file).map((u) => `${short(u.from)}: ${u.names}`),
  };
}
