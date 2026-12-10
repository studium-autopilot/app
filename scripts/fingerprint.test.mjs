import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { platformFingerprint } from "./fingerprint.mjs";

// Each fingerprint of the real project takes 10 to 20 s on a PC (minutes on a cold cache); the three case runs go at once.
const SLOW_MS = 600_000;
const root = fileURLToPath(new URL("..", import.meta.url));
const project = join(root, "apps", "mobile");
const cases = fileURLToPath(new URL("./fingerprint-cases.mjs", import.meta.url));
const bash =
  process.platform === "win32"
    ? join(execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(), "..", "..", "..", "bin", "bash.exe")
    : "bash";

// An Android-only local config plugin needs a file to hash: a stand-in in the folder the config names, removed afterwards.
const pluginDir = join(project, "plugins", "android");
const pluginFile = `plugins/android/fingerprint-test-${process.pid}.js`;
const madeDirs = [];
let ios;
let android;
let unset;

/** The cases of one mode, from their own process (`fingerprint-cases.mjs`). */
async function runCases(mode) {
  const env = { ...process.env };
  delete env.SA_FINGERPRINT_PLATFORM;
  const { stdout } = await promisify(execFile)(process.execPath, [cases, project, mode, pluginFile], {
    env,
    maxBuffer: 1 << 20,
    timeout: SLOW_MS,
  });
  return JSON.parse(stdout);
}

beforeAll(async () => {
  for (const dir of [join(project, "plugins"), pluginDir]) {
    try {
      mkdirSync(dir);
      madeDirs.unshift(dir);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  writeFileSync(join(project, pluginFile), "module.exports = (config) => config;\n");
  [ios, android, unset] = await Promise.all([runCases("ios"), runCases("android"), runCases("unset")]);
}, SLOW_MS);

afterAll(() => {
  rmSync(join(project, pluginFile), { force: true });
  for (const dir of madeDirs) if (readdirSync(dir).length === 0) rmdirSync(dir);
});

// Each Android-only edit, and the part of fingerprint.config.js that keeps it out of the iOS fingerprint.
const EDITS = {
  androidBlock: "an `android` block (ANDROID_ONLY.configKeys)",
  pluginOption: "expo-widgets' `enableAndroid` (ANDROID_ONLY.pluginOptions)",
  secureStoreOption: 'A6\'s ["expo-secure-store", { configureAndroidBackup }] (the option dropped, then the bare name)',
  pluginEntry: "a plugins/android/ entry listed in `plugins` (fromPluginFolder)",
  pluginFile: "a plugins/android/ plugin file (ignorePaths)",
  localPlugin: "a plugins/android/ plugin, its entry and its file",
};

describe("the iOS fingerprint", () => {
  for (const [edit, what] of Object.entries(EDITS)) {
    it(`(a) stays the same with ${what}`, () => {
      expect(ios[edit]).toBe(ios.none);
    });
  }

  it("would change with each of those edits without the config, so (a) proves the config", () => {
    const { none, stripped: _stripped, ...changed } = unset.iosWithoutConfig;
    for (const [edit, hash] of Object.entries(changed)) expect({ edit, hash }).not.toEqual({ edit, hash: none });
  });

  it("(c) is the same as without the config on the project stripped of its Android-only parts", () => {
    expect(ios.none).toBe(unset.iosWithoutConfig.stripped);
  });
});

describe("the Android fingerprint", () => {
  it("(b) changes with each of the same edits", () => {
    const { none, copied: _copied, ...changed } = android;
    for (const [edit, hash] of Object.entries(changed)) expect({ edit, hash }).not.toEqual({ edit, hash: none });
    expect(new Set(Object.values(changed)).size).toBe(Object.keys(changed).length);
  });

  // A8's notifications/*.kt shipped in no new runtime: @expo/fingerprint hashes the plugin, not the files it copies (A286).
  it("(e) changes with a file a plugins/android/ plugin copies into the native project; the iOS one doesn't", () => {
    expect(android.copied.android).not.toBe(android.none);
    expect(android.copied.ios).toBe(ios.none);
  });

  it("differs from the iOS one", () => {
    expect(android.none).not.toBe(ios.none);
  });
});

describe("with SA_FINGERPRINT_PLATFORM unset, as eas-cli, EAS's build server or `npx @expo/fingerprint` run it", () => {
  it("the config changes nothing: the hash of both platforms is the one without it, Android-only parts included", () => {
    expect(unset.withConfig).toEqual(unset.withoutConfig);
    expect(unset.withConfig.androidBlock).not.toBe(unset.withConfig.none);
  });

  it("a value other than ios or android still fails, from the transform @expo/fingerprint doesn't catch", () => {
    expect(unset.badValue).toMatch(/SA_FINGERPRINT_PLATFORM is "web"/);
  });
});

describe("our scripts reach the transform", () => {
  const scripts = ["scripts/release.sh", "scripts/mac-build-sim.sh"];

  it("release.sh and mac-build-sim.sh hash only through scripts/fingerprint.mjs, which checks the transform ran", () => {
    for (const script of scripts) {
      const text = readFileSync(join(root, script), "utf8");
      const code = text.split("\n").filter((line) => !/^\s*#/.test(line)).join("\n");
      expect({ script, direct: /@expo\/fingerprint|fingerprint:generate|expo-updates fingerprint/.test(code) }).toEqual({
        script,
        direct: false,
      });
      const calls = [...code.matchAll(/scripts\/fingerprint\.mjs"? (\S+)/g)].map((match) => match[1]);
      expect(calls.length).toBeGreaterThan(0);
      for (const platform of calls) expect(["ios", "$platform", "combined"]).toContain(platform);
    }
  });

  it("mac-build-sim.sh --fingerprint prints the iOS fingerprint of fingerprint.mjs, with the screenshot build's config", async () => {
    const cache = mkdtempSync(join(tmpdir(), "fingerprint-sim-"));
    try {
      const env = { ...process.env, SA_PC_CACHE: cache };
      delete env.SA_FINGERPRINT_PLATFORM;
      const run = promisify(execFile);
      const sim = await run(bash, ["scripts/mac-build-sim.sh", "--fingerprint"], { cwd: root, env, timeout: SLOW_MS });
      const direct = await run(process.execPath, ["scripts/fingerprint.mjs", "ios", "apps/mobile"], {
        cwd: root,
        env: { ...env, EXPO_PUBLIC_SA_DEBUG: "1", EXPO_NO_TELEMETRY: "1" },
        timeout: SLOW_MS,
      });
      expect(sim.stdout.trim().split("\n").at(-1)).toBe(direct.stdout.trim());
    } finally {
      rmSync(cache, { recursive: true, force: true });
    }
  }, SLOW_MS);
});

describe("(d) a fingerprint of our scripts fails rather than hash without the per-platform config", () => {
  const folders = [];
  afterAll(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

  /** A project folder with `config` as its fingerprint.config.js, where it still finds the repo's @expo/fingerprint. */
  function projectWith(config) {
    const cache = join(root, "node_modules", ".cache");
    mkdirSync(cache, { recursive: true });
    const folder = mkdtempSync(join(cache, "fingerprint-test-"));
    folders.push(folder);
    writeFileSync(join(folder, "package.json"), '{ "name": "fingerprint-test", "private": true }\n');
    writeFileSync(join(folder, "fingerprint.config.js"), config);
    return folder;
  }

  it("with a config that throws while loading, which @expo/fingerprint alone would skip", async () => {
    const folder = projectWith('throw new Error("broken config");\n');
    await expect(platformFingerprint(folder, "ios")).rejects.toThrow("broken config");
  });

  it("with a config that loads but never sees the Expo config", async () => {
    const folder = projectWith("module.exports = {};\n");
    await expect(platformFingerprint(folder, "ios")).rejects.toThrow(/wasn't applied to the ios fingerprint/);
  }, SLOW_MS);

  it("with another platform's variable already set, or a platform it doesn't know", async () => {
    process.env.SA_FINGERPRINT_PLATFORM = "android";
    try {
      await expect(platformFingerprint(project, "ios")).rejects.toThrow(/SA_FINGERPRINT_PLATFORM is "android"/);
    } finally {
      delete process.env.SA_FINGERPRINT_PLATFORM;
    }
    await expect(platformFingerprint(project, "web")).rejects.toThrow(/must be ios or android/);
  });
});
