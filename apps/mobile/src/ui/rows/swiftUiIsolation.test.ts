import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const mobileRoot = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))));

/** Matches static `from`, side-effect `import "..."`, dynamic `import("...")`, and `require("...")` of `@expo/ui/swift-ui`. */
const FORBIDDEN_SWIFT_UI =
  /(?:(?:from|import)\s+["']@expo\/ui\/swift-ui(?:\/[^"']*)?["']|\b(?:import|require)\s*\(\s*["']@expo\/ui\/swift-ui(?:\/[^"']*)?["']\s*\))/;

export function hasForbiddenSwiftUiImport(source: string): boolean {
  return FORBIDDEN_SWIFT_UI.test(source);
}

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
  it("detects static, side-effect, dynamic, and require imports of @expo/ui/swift-ui", () => {
    expect(hasForbiddenSwiftUiImport('import { Host } from "@expo/ui/swift-ui";')).toBe(true);
    expect(hasForbiddenSwiftUiImport('import { tint } from "@expo/ui/swift-ui/modifiers";')).toBe(true);
    expect(hasForbiddenSwiftUiImport('import "@expo/ui/swift-ui";')).toBe(true);
    expect(hasForbiddenSwiftUiImport('const ui = await import("@expo/ui/swift-ui");')).toBe(true);
    expect(hasForbiddenSwiftUiImport('const ui = require("@expo/ui/swift-ui/modifiers");')).toBe(true);
    expect(hasForbiddenSwiftUiImport('// mentions "@expo/ui/swift-ui" in a comment only')).toBe(false);
  });

  it("never imports @expo/ui/swift-ui outside .ios.ts/.ios.tsx adapters in app/ and src/", () => {
    const offenders: string[] = [];
    for (const root of [join(mobileRoot, "src"), join(mobileRoot, "app")]) {
      for (const file of walk(root)) {
        if (/\.ios\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
        const text = readFileSync(file, "utf8");
        if (hasForbiddenSwiftUiImport(text)) {
          offenders.push(relative(mobileRoot, file).replace(/\\/g, "/"));
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
