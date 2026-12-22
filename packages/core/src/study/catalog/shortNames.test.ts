import { describe, expect, it } from "vitest";
import shortNames from "../../../data/short-names.json";
import { CENTRAL_DEPARTMENT } from "./department";
import { moduleShortName } from "./lookup";
import { bundledCatalog, PROGRAMMES } from "./registry";

const ENTRIES: Readonly<Record<string, string>> = shortNames;

/** Maximum character length across week-box short names (calibrated against the narrowest iPhone 45-minute box). */
const MAX_SHORT_LENGTH = 21;
/** Maximum character length for a module name without a short-names entry (after optional subtitle/bracket stripping). */
const MAX_UNSHORTENED_LENGTH = 22;

const DANGLING_PUNCT = /[:\-–/(,;]$/;
const DANGLING_WORD =
  /^(in|im|der|die|das|des|den|dem|und|für|von|vom|zur|zum|mit|auf|an|am|the|of|and|for|on|to|with|&)$/i;

function mainForm(text: string): string {
  let bare = text;
  while (/\([^()]*\)/.test(bare)) bare = bare.replace(/\s*\([^()]*\)/g, "");
  return (bare.trim().split(/: | [-–] /)[0] ?? bare).trim();
}

describe("short-names.json", () => {
  const catalogs = PROGRAMMES.map(({ id }) => bundledCatalog(id));
  const knownCodes = new Set(catalogs.flatMap((c) => c.modules.map((m) => m.code)));

  it("has valid, clean, sorted entries within the week-box budget and no orphan codes", () => {
    const keys = Object.keys(ENTRIES);
    expect(keys.length).toBeGreaterThan(1000);
    expect(keys).toEqual([...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));

    const issues: string[] = [];
    for (const [code, name] of Object.entries(ENTRIES)) {
      if (!knownCodes.has(code)) issues.push(`${code}: unknown module code`);
      if (name.length === 0 || name !== name.trim() || /\s{2,}/.test(name)) {
        issues.push(`${code}: invalid whitespace in "${name}"`);
      }
      if (name.length > MAX_SHORT_LENGTH) issues.push(`${code}: too long (${name.length}) "${name}"`);
      if (DANGLING_PUNCT.test(name)) issues.push(`${code}: dangling punctuation "${name}"`);
      const lastWord = name.split(" ").at(-1) ?? "";
      if (DANGLING_WORD.test(lastWord) || lastWord === "a") issues.push(`${code}: dangling trailing word "${name}"`);
      const opens = (name.match(/\(/g) ?? []).length;
      const closes = (name.match(/\)/g) ?? []).length;
      if (opens !== closes) issues.push(`${code}: unbalanced parentheses "${name}"`);
    }
    expect(issues).toEqual([]);
  });

  it("never collapses distinct module titles to the same short name within any bundled catalog", () => {
    const collisions: string[] = [];
    for (const catalog of catalogs) {
      const byName = new Map<string, Set<string>>();
      for (const module of catalog.modules) {
        const name = moduleShortName(catalog, module.code);
        const titles = byName.get(name) ?? new Set<string>();
        titles.add(module.title);
        byName.set(name, titles);
      }
      for (const [name, titles] of byName) {
        if (titles.size > 1) {
          collisions.push(`${catalog.id}: "${name}" <- ${[...titles].join(" | ")}`);
        }
      }
    }
    expect(collisions).toEqual([]);
  });

  it("covers long module titles across every bundled catalog and department", () => {
    const uncovered: string[] = [];
    for (const catalog of catalogs) {
      for (const module of catalog.modules) {
        const resolved = moduleShortName(catalog, module.code);
        const effective = catalog.department === CENTRAL_DEPARTMENT ? mainForm(resolved) : resolved;
        if (effective.length > MAX_UNSHORTENED_LENGTH) {
          uncovered.push(`${catalog.id} ${module.code}: "${resolved}" (${effective.length})`);
        }
      }
    }
    expect(uncovered).toEqual([]);
  });

  it("preserves existing WiWi short names and resolves non-WiWi short names", () => {
    const ecoba = bundledCatalog("ecoba-po2023");
    expect(moduleShortName(ecoba, "B130")).toBe("Internes ReWe");
    expect(moduleShortName(ecoba, "S111")).toBe("Wahrsch. & Risiko");
    expect(moduleShortName(ecoba, "B340A")).toBe("Organisation Grdl.");

    const informatik = bundledCatalog("bsc-informatik-po2021");
    expect(moduleShortName(informatik, "INFM1010")).toBe("Mathe Inf. 1");
    expect(moduleShortName(informatik, "INFM2420")).toBe("Theor. Inf. 1");

    const psychologie = bundledCatalog("bsc-psychologie-po2026");
    expect(moduleShortName(psychologie, "PSYALG1")).toBe("Allg. Psych. 1");
    expect(moduleShortName(psychologie, "BPSY-PSYDIAG")).toBe("Basis Diagn.");
  });

  it("disambiguates Lehramt Französisch and Spanisch short names for composed degrees", () => {
    const pairs = [
      ["bed-franzoesisch-po2015", "bed-spanisch-po2015"],
      ["bed-franzoesisch-po2022", "bed-spanisch-po2022"],
      ["med-franzoesisch-po2022", "med-spanisch-po2022"],
    ] as const;
    const thesisTitles = new Set(["Bachelorarbeit", "Masterarbeit"]);
    const collisions: string[] = [];

    for (const [fraId, spaId] of pairs) {
      const fra = bundledCatalog(fraId);
      const spa = bundledCatalog(spaId);
      const fraNames = new Map(
        fra.modules.filter((m) => !thesisTitles.has(m.title)).map((m) => [moduleShortName(fra, m.code), m.code]),
      );
      for (const m of spa.modules) {
        if (thesisTitles.has(m.title)) continue;
        const name = moduleShortName(spa, m.code);
        const fraCode = fraNames.get(name);
        if (fraCode) collisions.push(`${fraId}+${spaId}: "${name}" (${fraCode} vs ${m.code})`);
      }
    }
    expect(collisions).toEqual([]);
  });
});
