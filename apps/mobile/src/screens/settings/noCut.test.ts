import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = fileURLToPath(new URL(".", import.meta.url));

describe("Einstellungen", () => {
  it("never holds a name or a state to a line, so nothing ends in …", () => {
    // 11.11.2026: compact rows held the title to one line, "Quellen und Inter…" beside "5 Gruppen" on the iPhone.
    for (const file of readdirSync(here).filter((name) => name.endsWith(".tsx"))) {
      expect(readFileSync(join(here, file), "utf8"), file).not.toMatch(/numberOfLines|lineLimit|ellipsizeMode/);
    }
  });
});
