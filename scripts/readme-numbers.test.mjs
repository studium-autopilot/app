// The README's headline numbers come from the bundled catalogs, so they can't go stale unnoticed.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "packages", "core", "data", "catalogs");

describe("README.md", () => {
  it("states how many catalogs, programmes and departments the app bundles", () => {
    const catalogs = readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")));
    const programmes = new Set(catalogs.map((c) => c.programme)).size;
    const departments = new Set(catalogs.map((c) => c.department)).size;
    const readme = readFileSync(join(root, "README.md"), "utf8").replace(/\s+/g, " ");
    expect(readme).toContain(
      `**${catalogs.length} examination-regulation catalogs across ${programmes} programmes in ${departments} departments**`,
    );
  });
});
