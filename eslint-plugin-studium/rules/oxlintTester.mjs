// Runs `oxlint` against the real `eslint-plugin-studium` jsPlugin in a throwaway temp dir, so rule unit tests exercise the
// exact Rust+JS engine that enforces them in CI without needing ESLint as a dependency.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const oxlintBin = join(root, "node_modules", "oxlint", "bin", "oxlint");
const pluginPath = join(root, "eslint-plugin-studium", "index.mjs");

export function runStudiumRuleTest(ruleName, { valid, invalid }) {
  const dir = mkdtempSync(join(tmpdir(), `sa-studium-${ruleName}-`));
  try {
    writeFileSync(
      join(dir, "oxlint.config.mjs"),
      `export default { jsPlugins: [{ name: "studium", specifier: ${JSON.stringify(pluginPath)} }], categories: { correctness: "off" }, rules: { ${JSON.stringify(`studium/${ruleName}`)}: "error" } };\n`,
    );
    valid.forEach((code, i) => writeFileSync(join(dir, `valid_${i}.tsx`), `${code}\n`));
    invalid.forEach((entry, i) => writeFileSync(join(dir, `invalid_${i}.tsx`), `${entry.code}\n`));

    const res = spawnSync(
      process.execPath,
      [oxlintBin, "-c", join(dir, "oxlint.config.mjs"), "--format", "json", "."],
      {
        cwd: dir,
        encoding: "utf8",
      },
    );
    if (res.error) throw res.error;
    if (res.status !== 0 && res.status !== 1) {
      throw new Error(`oxlint exited with ${res.status}:\n${res.stderr || res.stdout}`);
    }
    const expectedCode = `studium(${ruleName})`;
    const byFile = new Map();
    for (const d of JSON.parse(res.stdout).diagnostics) {
      byFile.set(d.filename, [...(byFile.get(d.filename) ?? []), d]);
    }

    valid.forEach((_, i) => expect(byFile.get(`valid_${i}.tsx`), `valid[${i}]`).toBeUndefined());
    invalid.forEach((entry, i) => {
      const diags = byFile.get(`invalid_${i}.tsx`) ?? [];
      expect(diags, `invalid[${i}]`).toHaveLength(entry.errors.length);
      entry.errors.forEach((err, j) => {
        expect(diags[j].code).toBe(expectedCode);
        if (err.message instanceof RegExp) expect(diags[j].message).toMatch(err.message);
        else if (typeof err.message === "string") expect(diags[j].message).toContain(err.message);
      });
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
