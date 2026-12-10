/**
 * The selector and import rules eslint.config.mjs sets itself: time and Node APIs in the packages, and the target of every
 * `Protected` group in the app's routes.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);

/** The lines `ruleId` rejects in `code` as the text of `file`. */
async function findings(code, file, ruleId) {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === ruleId).map((m) => m.line);
}

const PACKAGE = "packages/core/src/catalog/probe.ts";

describe("the packages' time rules", () => {
  // `Date()` without `new` and the global object's `Date` passed: only `new Date`, `Date.now` and `Date.parse` were named.
  it("reject Date called without new and Date reached through the global object", async () => {
    const code = [
      "export const a = Date();",
      "export const b = globalThis.Date.now();",
      "export const c = new globalThis.Date(0);",
      "export const d = new Date(0);",
      "export const e = Date.UTC(2026, 0, 1);",
    ].join("\n");
    expect(await findings(code, PACKAGE, "no-restricted-syntax")).toEqual([1, 2, 3, 4]);
  });
});

describe("the packages' Node rule", () => {
  // Only eight modules were named, so `child_process` or `worker_threads` passed without their `node:` prefix.
  it("rejects every Node built-in, with or without node:", async () => {
    const code = [
      'import { execFile } from "child_process";',
      'import { Worker } from "worker_threads";',
      'import { readFile } from "node:fs";',
      'import { a } from "./local";',
      "export const x = [execFile, Worker, readFile, a];",
    ].join("\n");
    expect(await findings(code, PACKAGE, "no-restricted-imports")).toEqual([1, 2, 3]);
  });
});

describe("the app's Protected groups", () => {
  const LAYOUT = "apps/mobile/app/_layout.tsx";
  const group = (attribute) =>
    `import { Stack } from "expo-router";\nexport const A = () => <Stack.Protected guard ${attribute}><Stack.Screen name="a" /></Stack.Protected>;\n`;

  // `redirectTo={undefined}` named the attribute and so passed, but gives the router no target.
  it("reject a redirectTo that names no route", async () => {
    for (const attribute of ["", "redirectTo={undefined}", "redirectTo={null}", 'redirectTo=""', "redirectTo={''}", "redirectTo"]) {
      expect(await findings(group(attribute), LAYOUT, "no-restricted-syntax"), attribute).toEqual([2]);
    }
  });

  it("pass a route", async () => {
    expect(await findings(group('redirectTo="/einrichtung"'), LAYOUT, "no-restricted-syntax")).toEqual([]);
    expect(await findings(group("redirectTo={target}"), LAYOUT, "no-restricted-syntax")).toEqual([]);
  });
});
