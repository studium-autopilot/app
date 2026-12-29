import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const scripts = join(import.meta.dirname, "../apps/connector/scripts");
const node = (...args) => execFileSync(process.execPath, args, { encoding: "utf8", timeout: 30_000 }).trim();

describe("the connector's deploy script", () => {
  it("finds the repo's wrangler, in the version it insists on, and vitest", () => {
    const wanted = /"\$\(wrangler --version [^\n]*\)" = (\S+) \]/.exec(
      readFileSync(join(scripts, "phase3-common.sh"), "utf8"),
    )?.[1];
    expect(wanted).toMatch(/^\d+\.\d+\.\d+$/);
    expect(
      node(node(join(scripts, "bin-of.mjs"), "wrangler"), "--version")
        .split("\n")
        .at(-1),
    ).toBe(wanted);
    expect(node(node(join(scripts, "bin-of.mjs"), "vitest"), "--version")).toMatch(/^vitest\/\d/);
  });
});
