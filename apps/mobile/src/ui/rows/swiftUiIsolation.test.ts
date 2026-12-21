import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const mobileRoot = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))));

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("@expo/ui/swift-ui platform isolation", () => {
  it("never imports @expo/ui/swift-ui outside .ios.ts/.ios.tsx adapters in app/ and src/", () => {
    const offenders: string[] = [];
    for (const root of [join(mobileRoot, "src"), join(mobileRoot, "app")]) {
      for (const file of walk(root)) {
        if (/\.ios\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
        const text = readFileSync(file, "utf8");
        if (/from\s+["']@expo\/ui\/swift-ui/.test(text)) {
          offenders.push(relative(mobileRoot, file).replace(/\\/g, "/"));
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
