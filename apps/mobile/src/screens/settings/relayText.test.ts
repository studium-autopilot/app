import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { DAYS, OPEN } from "@studium-autopilot/relay/server";
import { describe, expect, it } from "vitest";
import { SEEN_KIND } from "../../data/documentRepo";
import { NEVER_WORDS, RELAY_CONSENT_PARTS, SYNCED_KIND_WORDS, SYNCED_SETTING_WORDS } from "./relayText";

const part = (label: string) => RELAY_CONSENT_PARTS.find((one) => one.label === label)?.text ?? "";
const SRC = join(__dirname, "../..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "testing" ? [] : sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("relay consent completeness (rule 10)", () => {
  it("names every declared synced data kind in the consent", () => {
    const declared = [...readFileSync(join(SRC, "data/userRows.ts"), "utf8").matchAll(/^\s*\|\s*"(\w+)"/gm)].map(
      (match) => match[1],
    );
    expect(declared.length).toBeGreaterThan(10);
    expect([...Object.keys(SYNCED_KIND_WORDS), "setting"].sort()).toEqual(
      [...declared, SEEN_KIND, "learningEvent"].sort(),
    );
    for (const [kind, words] of Object.entries({ ...SYNCED_KIND_WORDS, ...SYNCED_SETTING_WORDS }))
      expect(part("Was geht"), kind).toContain(words);
  });

  it("covers every row kind written anywhere in src/", () => {
    const written = new Set<string>();
    for (const path of sources(SRC)) {
      const text = readFileSync(path, "utf8");
      for (const match of text.matchAll(/\b(?:putRow|deleteRow|liveRows)\(\s*\w+\s*,\s*"(\w+)"/g))
        written.add(match[1] as string);
    }
    expect(written.size).toBeGreaterThan(5);
    for (const kind of written) expect([...Object.keys(SYNCED_KIND_WORDS), "setting"], kind).toContain(kind);
  });

  it("names everything that never goes in its own part and never lists secrets under Was geht", () => {
    for (const words of NEVER_WORDS) expect(part("Was nie geht")).toContain(words);
    expect(part("Was geht")).not.toMatch(/Uni-Login|Mail|Kalender-Link|KI-Assistent/);
  });

  it("names the ends the server's limits set", () => {
    const ends = part("Beenden");
    expect(ends).toContain(`nach ${DAYS.unseen} Tagen ohne Abgleich`);
    expect(ends).toContain(`nach ${OPEN.idleDays} Tagen ohne Änderung`);
    expect(ends).toContain(`nach ${OPEN.loneMs / 3_600_000} Stunden oder ${DAYS.lone} Tagen`);
  });
});
