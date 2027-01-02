import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));
const ENDINGS = ["", ".ts", ".tsx", ".ios.ts", ".ios.tsx", ".android.ts", ".android.tsx", ".web.ts", ".web.tsx"];
const MOVES =
  /^(react-native-reanimated|react-native-gesture-handler|react-native-worklets|@shopify\/react-native-skia)(\/|$)/;

/** What a file runs as soon as it is loaded: its imports, neither those of types alone nor `import()`. */
const importsOf = (file: string): string[] =>
  [...readFileSync(file, "utf8").matchAll(/^(?:import|export)\s(?!type\b)(?:[^"';]*?\sfrom\s)?"([^"]+)"/gm)].map(
    ([, name]) => name ?? "",
  );

describe("the root layout", () => {
  // It runs at every start of the app. What moves the first start would hold up each of them, also for who was set up long ago.
  it("loads nothing that only the first start needs", () => {
    const from = new Map<string, string | null>([[join(root, "app/_layout.tsx"), null]]);
    const found: string[] = [];
    for (const [file] of from)
      for (const name of importsOf(file)) {
        if (MOVES.test(name)) found.push(`${relative(root, file)} loads ${name}, for ${from.get(file) ?? "itself"}`);
        if (!name.startsWith(".")) continue;
        const at = join(dirname(file), name);
        for (const path of ENDINGS.flatMap((ending) => [at + ending, join(at, `index${ending}`)]))
          if (/\.tsx?$/.test(path) && existsSync(path) && !from.has(path)) from.set(path, relative(root, file));
      }
    expect(from.size).toBeGreaterThan(100);
    expect(found).toEqual([]);
  });
});
