import { readFileSync } from "node:fs";
import { matchesGlob } from "node:path";
import { FuseV1Options } from "@electron/fuses";
import { describe, expect, it } from "vitest";
import { appVersion, builderConfig, checkConfig, FUSES, fuseStates, installerName, PACKAGE_NAME, prepareRelease, releaseEnv } from "./installer.mjs";

describe("appVersion", () => {
  it("reads the app's version, not a plist's", () => {
    const source = 'const P = `<plist version="1.0">`;\nconst config = {\n  name: "x",\n  version: "1.0.1",\n  runtimeVersion: R,\n};';
    expect(appVersion(source)).toBe("1.0.1");
  });

  it("refuses none or two versions", () => {
    expect(() => appVersion("const config = {};")).toThrow(/found 0/);
    expect(() => appVersion('  version: "1.0.0",\n  version: "1.0.1",\n')).toThrow(/found 2/);
  });
});

describe("prepareRelease", () => {
  /** A git that answers `status` with `porcelain`, `ls-files` with `lsFiles` and `rev-parse` with a commit, and records what it was asked. */
  const fakeGit = ({ porcelain = "", lsFiles = ["H AGENTS.md", "H docs/glossary.md", ""].join("\0") } = {}) => {
    const asked = [];
    const git = (...args) => {
      asked.push(args.join(" "));
      if (args[0] === "status") return porcelain;
      if (args[0] === "ls-files") return lsFiles;
      if (args[0] === "rev-parse") return "abc1234567\n";
      return "";
    };
    return { git, asked };
  };

  it("builds a clean tree's commit with the release environment, leaving the caller's alone", () => {
    const { git, asked } = fakeGit();
    const env = { PATH: "C:\\bin", EXPO_PUBLIC_SA_DEBUG: "1" };
    const release = prepareRelease({ git, env });
    expect(release).toEqual({ build: true, commit: "abc1234567", env: { PATH: "C:\\bin", EXPO_NO_DOTENV: "1" } });
    expect(asked).toContain("status --porcelain -z --untracked-files=all");
    expect(env).toEqual({ PATH: "C:\\bin", EXPO_PUBLIC_SA_DEBUG: "1" });
  });

  it("drops every EXPO_PUBLIC_ value of the shell from a release, which Expo would write into the page", () => {
    const env = { PATH: "C:\\bin", EXPO_PUBLIC_SA_DEBUG: "1", EXPO_PUBLIC_SA_DATE: "2026-11-16", expo_public_x: "y", EXPO_NO_TELEMETRY: "1" };
    expect(releaseEnv(env)).toEqual({ PATH: "C:\\bin", EXPO_NO_TELEMETRY: "1", EXPO_NO_DOTENV: "1" });
  });

  it("refuses changed, staged and untracked paths, naming a rename once, with no commit and no environment", () => {
    const porcelain = [" M apps/desktop/package.json", "A  docs/desktop.md", "?? notes.txt", "R  new name.ts", "old name.ts", ""].join("\0");
    const release = prepareRelease({ git: fakeGit({ porcelain }).git, env: {} });
    expect(release).toEqual({
      build: false,
      lines: [expect.stringMatching(/working tree has changes/), "  apps/desktop/package.json", "  docs/desktop.md", "  notes.txt", "  new name.ts"],
    });
  });

  it("refuses tracked files whose changes git status hides: assume-unchanged (lowercase) or skip-worktree (S)", () => {
    const lsFiles = ["H AGENTS.md", "h docs/glossary.md", "S apps/desktop/package.json", "s docs/desktop.md", "H docs/sync.md", ""].join("\0");
    const release = prepareRelease({ git: fakeGit({ lsFiles }).git, env: {} });
    expect(release).toEqual({
      build: false,
      lines: [expect.stringMatching(/assume-unchanged or skip-worktree/), "  docs/glossary.md", "  apps/desktop/package.json", "  docs/desktop.md"],
    });
  });

  it("names both, changes and hidden files, in one refusal", () => {
    const release = prepareRelease({ git: fakeGit({ porcelain: "?? notes.txt\0", lsFiles: "h docs/glossary.md\0" }).git, env: {} });
    expect(release.lines).toEqual([expect.stringMatching(/working tree has changes/), "  notes.txt", expect.stringMatching(/skip-worktree/), "  docs/glossary.md"]);
  });

  it("lists twenty paths and counts the rest", () => {
    const porcelain = Array.from({ length: 23 }, (_, i) => `?? file${i}.txt`).join("\0");
    const { lines } = prepareRelease({ git: fakeGit({ porcelain }).git, env: {} });
    expect(lines).toHaveLength(22);
    expect(lines.at(-1)).toBe("  … and 3 more");
  });
});

describe("builderConfig", () => {
  const config = builderConfig({ version: "1.0.1", commit: "abc1234567", icon: "icon.png", include: "installer.nsh", output: "release" });

  it("is a per-user NSIS installer with a Start-menu entry that keeps the student's data", () => {
    expect(config.win.target).toEqual([{ target: "nsis", arch: ["x64"] }]);
    expect(config.nsis).toMatchObject({ oneClick: true, perMachine: false, createStartMenuShortcut: true, deleteAppDataOnUninstall: false });
    expect(config.nsis.artifactName).toBe(installerName("1.0.1", "abc1234567"));
    expect(config.extraMetadata).toMatchObject({ name: PACKAGE_NAME, version: "1.0.1" });
  });

  it("names the publisher Windows shows under Apps, without an e-mail address", () => {
    expect(config.extraMetadata.author).toEqual({ name: "Philip Walter" });
    expect(JSON.stringify(config)).not.toMatch(/@|email/i);
  });

  it("removes the installer's copy for electron-updater from the folder its package name gives", () => {
    expect(config.nsis.include).toBe("installer.nsh");
    const script = readFileSync(new URL("../installer.nsh", import.meta.url), "utf8");
    const folders = [...script.matchAll(/\$LOCALAPPDATA\\([^\\"]+)/g)].map((match) => match[1]);
    expect(folders).toEqual([`${PACKAGE_NAME}-updater`, `${PACKAGE_NAME}-updater`]);
    expect(script).toMatch(/!macro customInstall\s+!insertmacro removeInstallerCopy/);
    expect(script).toMatch(/!macro customUnInstall\s+!insertmacro removeInstallerCopy/);
  });

  it("has no update source and packs only the build", () => {
    expect(config.publish).toBeNull();
    expect(config.nsis.differentialPackage).toBe(false);
    expect(config.win.publish).toBeUndefined();
    expect(config.nsis.publish).toBeUndefined();
    expect(JSON.stringify(config)).not.toMatch(/update|provider|feed/i);
  });

  it("builds a package without an updater dependency or a publish feed of its own", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "bundleDependencies", "bundledDependencies"]) {
      expect(JSON.stringify(pkg[field] ?? {}), field).not.toMatch(/updater/i);
    }
    // electron-builder would read its configuration, a publish feed included, from a `build` key here.
    expect(pkg.build).toBeUndefined();
    expect(JSON.stringify(pkg)).not.toMatch(/publish|updater|provider/i);
  });

  it("packs the build's files and nothing else lying in the git-ignored dist/", () => {
    const packed = (path) => {
      const include = config.files.filter((pattern) => !pattern.startsWith("!"));
      const exclude = config.files.filter((pattern) => pattern.startsWith("!")).map((pattern) => pattern.slice(1));
      return include.some((pattern) => matchesGlob(path, pattern)) && !exclude.some((pattern) => matchesGlob(path, pattern));
    };
    for (const path of ["package.json", "dist/main.cjs", "dist/preload.cjs", "dist/web/index.html", "dist/web/_expo/static/js/web/entry-1a2b.js"]) {
      expect(packed(path), path).toBe(true);
    }
    for (const path of ["dist/zz-stale-probe.txt", "dist/old-main.cjs", "dist/stale/web/index.html", "dist/main.cjs.map", "dist/web/_expo/static/js/web/entry-1a2b.js.map", "src/main/main.ts"]) {
      expect(packed(path), path).toBe(false);
    }
  });

  it("switches off Node, NODE_OPTIONS, --inspect and file:// privileges, encrypts cookies, and loads only the checked app.asar", () => {
    expect(config.electronFuses).toBe(FUSES);
    expect(FUSES).toEqual({
      runAsNode: false,
      enableCookieEncryption: true,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: true,
      grantFileProtocolExtraPrivileges: false,
    });
  });

  it("packs the install check's copy the same way, unpacked into its own folder instead of an installer", () => {
    const copy = checkConfig({ version: "1.0.1", commit: "abc1234567", icon: "icon.png", include: "installer.nsh", output: "release" }, "check");
    expect(copy.win.target).toEqual([{ target: "dir", arch: ["x64"] }]);
    expect(copy.directories).toEqual({ output: "check" });
    expect({ ...copy, win: { ...copy.win, target: config.win.target }, directories: config.directories }).toEqual(config);
    // electron-builder rewrites the file list it is given; the copy's build comes after the installer's.
    const args = { version: "1.0.1", commit: "abc1234567", icon: "icon.png", include: "installer.nsh", output: "release" };
    builderConfig(args).files.fill(null);
    expect(checkConfig(args, "check").files).toContain("dist/main.cjs");
  });

  it("names every fuse it sets as the built exe's fuse wire does, for the install check", () => {
    const states = fuseStates(FUSES);
    expect(states).toEqual({
      RunAsNode: "off",
      EnableCookieEncryption: "on",
      EnableNodeOptionsEnvironmentVariable: "off",
      EnableNodeCliInspectArguments: "off",
      EnableEmbeddedAsarIntegrityValidation: "on",
      OnlyLoadAppFromAsar: "on",
      GrantFileProtocolExtraPrivileges: "off",
    });
    for (const name of Object.keys(states)) expect(FuseV1Options[name], name).toBeTypeOf("number");
  });
});
