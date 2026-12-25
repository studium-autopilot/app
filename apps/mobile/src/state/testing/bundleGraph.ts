/** Test support, imported only by tests: what a file brings into the app's bundle. */
import { readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";

/** Every module the bundler takes in from `entry` on iOS, type-only imports left out, and the packages they name. */
export function bundleGraph(mobile: string, entry: string) {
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
  visit(join(mobile, entry));
  const short = (file: string) => relative(mobile, file).replaceAll("\\", "/");
  return {
    files: [...files].map(short),
    packages: [...packages],
    /** The modules that import `file`. */
    users: (file: string) => uses.filter((u) => short(u.to) === file).map((u) => short(u.from)),
    named: (file: string) => uses.filter((u) => short(u.to) === file).map((u) => `${short(u.from)}: ${u.names}`),
  };
}
