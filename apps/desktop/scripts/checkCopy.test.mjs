import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPackage } from "@electron/asar";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { REFUSED_EXIT as APP_REFUSED_EXIT, launchOf } from "../src/main/launch";
import { REFUSED_EXIT, asarFiles, buildKinds, copyProblems, refusedStarts } from "./checkCopy.mjs";

const MAIN = 'var x = 1;\nvar build = "release";\nvar switches = takesSwitches(build, isPackaged);\n';
const release = () => ({ files: new Map([["dist/main.cjs", "aa"], ["dist/web/index.html", "bb"], ["package.json", "cc"]]), main: MAIN, fuses: [49, 48, 48] });
const check = () => ({ ...release(), files: new Map([...release().files, ["dist/main.cjs", "dd"]]), main: MAIN.replace('"release"', '"check"') });

describe("the install check's copy of the release", () => {
  it("passes when it differs from the release in SA_BUILD only", () => {
    expect(copyProblems(release(), check())).toEqual([]);
  });

  it("fails on any other difference: a file, main.cjs beyond that line, the fuses", () => {
    const changed = check();
    changed.files.set("dist/web/index.html", "ee");
    changed.files.set("dist/web/extra.js", "ff");
    changed.files.delete("package.json");
    expect(copyProblems(release(), changed)).toEqual(["only in the check's copy: dist/web/extra.js", "differs: dist/web/index.html", "only in the release: package.json"]);
    expect(copyProblems(release(), { ...check(), main: `${check().main}var y = 2;\n` })).toEqual(["main.cjs differs in more than SA_BUILD"]);
    expect(copyProblems(release(), { ...check(), fuses: [49, 49, 48] })).toEqual(["the fuses differ"]);
  });

  it("fails when the release isn't one: no release line, or the check's copy given twice", () => {
    expect(copyProblems(check(), check())).toEqual(["the release's main.cjs has 0 SA_BUILD lines, not 1"]);
  });
});

describe("buildKinds", () => {
  it("reads the build a main.cjs was made as", () => {
    expect(buildKinds(MAIN)).toEqual(["release"]);
    expect(buildKinds(MAIN.replace('"release"', '"check"'))).toEqual(["check"]);
    expect(buildKinds("var x = 1;\n")).toEqual([]);
  });

  it("finds the one line esbuild writes for the main process as build.mjs builds it", async () => {
    const out = mkdtempSync(join(tmpdir(), "sa-build-kind-"));
    try {
      const outfile = join(out, "main.cjs");
      const entry = fileURLToPath(new URL("../src/main/main.ts", import.meta.url));
      for (const kind of ["release", "check", "source"]) {
        await build({ entryPoints: [entry], outfile, bundle: true, platform: "node", format: "cjs", target: "node24", external: ["electron"], logLevel: "silent", define: { SA_BUILD: JSON.stringify(kind) } });
        expect(buildKinds(readFileSync(outfile, "utf8")), kind).toEqual([kind]);
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

describe("an app.asar's files", () => {
  it("are every file at any depth, with its hash, and no folder", async () => {
    const base = mkdtempSync(join(tmpdir(), "sa-asar-"));
    try {
      mkdirSync(join(base, "app", "dist", "web", "_expo", "static"), { recursive: true });
      writeFileSync(join(base, "app", "package.json"), "{}");
      writeFileSync(join(base, "app", "dist", "main.cjs"), "main");
      writeFileSync(join(base, "app", "dist", "web", "_expo", "static", "entry.js"), "entry");
      await createPackage(join(base, "app"), join(base, "app.asar"));
      const sha = (text) => createHash("sha256").update(text).digest("hex");
      expect(asarFiles(join(base, "app.asar"))).toEqual(
        new Map([
          ["dist/main.cjs", sha("main")],
          ["dist/web/_expo/static/entry.js", sha("entry")],
          ["package.json", sha("{}")],
        ]),
      );
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

describe("the starts the installed exe refuses", () => {
  const starts = refusedStarts("D:\\probe\\x", [9333, 9334]);

  it("cover the app's switches and the doors D481 names, each refused by the app's own rule", () => {
    expect(starts.map((start) => start.arg.split("=")[0])).toEqual([
      "--sa-query",
      "--sa-profile",
      "--remote-debugging-port",
      "--remote-debugging-pipe",
      "--inspect",
      "--js-flags",
      "--user-data-dir",
      "--load-extension",
      "--proxy-server",
      "--ignore-certificate-errors",
      "-remote-debugging-port",
      "/remote-debugging-port",
    ]);
    const shipped = { firstArg: 1, build: "release", packaged: true, hasSwitch: () => false };
    for (const { arg } of starts) expect(launchOf(["Studium Autopilot.exe", arg], shipped).kind, arg).toBe("refused");
  });

  it("name the ports to watch and the folder that must not appear", () => {
    expect(starts.filter((start) => start.port).map((start) => start.port)).toEqual([9333, 9334, 9333, 9333]);
    expect(starts.filter((start) => start.folder).length).toBe(3);
  });

  it("expect the app's exit code", () => {
    expect(REFUSED_EXIT).toBe(APP_REFUSED_EXIT);
  });
});
