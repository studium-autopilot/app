import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fitsEveryPhone, PHONES, shownForm, tutorialLines } from "../today/testing/weekDevices";
import { SHORT_NAME_TABLE } from "./shortNameTable";
import { curatedName, ruleForms, ruleName, seriesOf, shortNameMap, shortNames, type NamedModule } from "./shortNames";

/** Every bundled catalog file as its source gives it, before core adds the generated short names. */
const CATALOGS = new URL("../../../../../packages/core/data/catalogs/", import.meta.url);
const catalogs = readdirSync(CATALOGS)
  .filter((file) => file.endsWith(".json"))
  .map((file) => JSON.parse(readFileSync(new URL(file, CATALOGS), "utf8")) as { id: string; modules: NamedModule[] });
const own = (module: NamedModule): NamedModule => ({ code: module.code, title: module.title, ...(module.short ? { short: module.short } : {}) });
/** Each module once: a code names one module in every catalog. */
const modules = [...new Map(catalogs.flatMap((catalog) => catalog.modules).map((module) => [module.code, own(module)])).values()];
const names = shortNames(modules, fitsEveryPhone);

describe("the rules of short names (Philip, 17.11.: a box names its module readably, not by the title's first words)", () => {
  it("cuts an opening as German does, drops 'in die' and takes the subject's short word ('Einf. BWL', 'Grdl. Steuern')", () => {
    expect(ruleForms("Einführung in die Betriebswirtschaftslehre (für Lehramtsstudierende)")).toEqual([
      "Einführung in die Betriebswirtschaftslehre",
      "Einf. Betriebswirtschaftslehre",
      "Einf. BWL",
    ]);
    expect(ruleForms("Grundlagen der Besteuerung")).toEqual(["Grundlagen der Besteuerung", "Grdl. Besteuerung", "Grdl. Steuern"]);
  });

  it("drops wording that names no subject and keeps the number", () => {
    expect(ruleForms("Topics in Public Policy I")).toEqual(["Topics in Public Policy I", "Public Policy I"]);
    expect(ruleForms("Aspects of Marketing Management 1")).toContain("Marketing Mgmt. 1");
    expect(ruleForms("Mikroökonomik für Lehramtsstudierende")).toContain("Mikroökonomik");
  });

  it("names a thesis and a Master's 'Advanced Topics' by their kind: the programme is the catalog's", () => {
    expect(ruleForms("Master Thesis in Data Science in Business and Economics")).toContain("Masterarbeit");
    expect(ruleForms("Bachelorarbeit International Business Administration")).toContain("Bachelorarbeit");
    expect(ruleForms("Advanced Topics in European Management")).toContain("Advanced Topics");
  });

  it("writes a subject as German students say it, then cuts one word at a time, the longest first", () => {
    expect(ruleForms("Advanced Microeconomics I")).toEqual(["Advanced Microeconomics I", "Advanced Mikro I", "Adv. Mikro I"]);
    expect(ruleForms("Advanced Corporate Finance")).toEqual(["Advanced Corporate Finance", "Advanced Corp. Finance", "Adv. Corp. Finance", "Adv. Corp. Fin."]);
    expect(ruleForms("Internes Rechnungswesen")).toEqual(["Internes Rechnungswesen", "Internes ReWe"]);
  });

  it("splits a series' number off its stem, a roman numeral, a number or a letter", () => {
    expect(seriesOf("Banking and Finance VII")).toEqual({ stem: "Banking and Finance", number: "VII" });
    expect(seriesOf("Sustainable Governance B")).toEqual({ stem: "Sustainable Governance", number: "B" });
    expect(seriesOf("Data Science Techniques 8")).toEqual({ stem: "Data Science Techniques", number: "8" });
    expect(seriesOf("Global Strategy")).toEqual({ stem: "Global Strategy", number: null });
  });

  it("gives a series one step, the first at which every member fits", () => {
    const series = ["I", "II", "VII"].map((n, i) => ({ code: `B3X${i}`, title: `Banking and Finance ${n}` }));
    // "Banking & Finance I" fits 19 letters, "II" and "VII" only once Finance is cut: all three take that step.
    const names = ruleName(series, (name) => name.length <= 19);
    expect([...(names?.values() ?? [])]).toEqual(["Banking & Fin. I", "Banking & Fin. II", "Banking & Fin. VII"]);
    expect(ruleName(series, () => false)).toBeUndefined();
  });

  it("keeps a module's own name where it fits, the source's short name first, and else takes the curated or the rules' name", () => {
    // A stand-in for the box: no word of 13 letters or more.
    const fits = (name: string) => !/\p{L}{13,}/u.test(name);
    const result = shortNames(
      [
        { code: "B290", title: "Global Strategy" },
        { code: "S100", title: "Mathematische Methoden der Wirtschaftswissenschaft", short: "Mathe" },
        { code: "B130", title: "Internes Rechnungswesen", short: "Rechnungswesen" },
        { code: "E331", title: "Arbeitsmarktökonomik" },
        { code: "X999", title: "Wirtschaftswissenschaftliche Kostenrechnungsmethodik" },
      ],
      fits,
    );
    expect(Object.fromEntries(result)).toEqual({
      B290: { name: "Global Strategy", source: "own" },
      S100: { name: "Mathe", source: "own" },
      B130: { name: "Internes ReWe", source: "rule" },
      E331: { name: "Arbeitsmarkt", source: "table" },
      X999: { name: "Wirtschaftswissenschaftliche Kostenrechnungsmethodik", source: "none" },
    });
    expect(curatedName("Data Science Techniques 8")).toBe("DS-Techniken 8");
  });
});

describe("the short names of every bundled catalog", () => {
  it("are what packages/core/data/short-names.json holds (npx vitest run <this file> -u writes it)", async () => {
    await expect(`${JSON.stringify(shortNameMap(modules, fitsEveryPhone), null, 2)}\n`).toMatchFileSnapshot("../../../../../packages/core/data/short-names.json");
  });

  it("name every module of every programme whole in the narrowest iPhone's 45 minutes, none by its first words", () => {
    expect([...names].filter(([, name]) => name.source === "none").map(([code, name]) => `${code} ${name.name}`)).toEqual([]);
    const by = (source: string) => [...names.values()].filter((name) => name.source === source).length;
    // 269 modules on 17.11.: 44 fit as they are, 81 by the rules, 144 from the table.
    expect({ own: by("own"), rule: by("rule"), table: by("table") }).toEqual({ own: 44, rule: 81, table: 144 });
  });

  it("mean one module by one code in every catalog: one title, one short name of its own", () => {
    for (const catalog of catalogs) {
      for (const module of catalog.modules) {
        const one = modules.find((m) => m.code === module.code);
        expect(own(module), `${catalog.id} ${module.code}`).toEqual(one);
      }
    }
  });

  it("tell a catalog's modules apart as the boxes show them: two read alike only where their titles do (B430A and B430B)", () => {
    // What a box shows, not the name it is given: it cut B340A's title at its dash to B340's "Organisation".
    const twins = new Set<string>();
    for (const device of PHONES) {
      for (const catalog of catalogs) {
        const titles = new Map<string, Set<string>>();
        for (const module of catalog.modules) {
          const name = names.get(module.code)?.name ?? module.title;
          const shown = shownForm(tutorialLines(device, name), name) ?? name;
          titles.set(shown, (titles.get(shown) ?? new Set()).add(module.title));
        }
        for (const [shown, set] of titles) if (set.size > 1) twins.add(`${catalog.id}: ${shown} ← ${[...set].join(" / ")}`);
      }
    }
    expect([...twins]).toEqual([]);
  });

  it("name every thesis alike, and never cut a word into another one ('Ökonom.' reads as Ökonomie, 'PS' as Proseminar)", () => {
    const theses = modules.filter((module) => /^(?:Master Thesis|Masterarbeit)\b/.test(module.title));
    expect(new Set(theses.map((module) => names.get(module.code)?.name))).toEqual(new Set(["Masterarbeit"]));
    expect([...names].filter(([, name]) => /Ökonom\.|\bPS\b/.test(name.name)).map(([code, name]) => `${code} ${name.name}`)).toEqual([]);
  });

  it("curate only what the rules don't give: each entry names a module of a catalog, and the rules alone would name it otherwise", () => {
    const stems = new Map<string, NamedModule[]>();
    for (const module of modules) {
      const { stem } = seriesOf(module.title);
      for (const key of [module.title, stem]) if (SHORT_NAME_TABLE[key]) stems.set(key, [...(stems.get(key) ?? []), module]);
    }
    expect(Object.keys(SHORT_NAME_TABLE).filter((key) => !stems.has(key))).toEqual([]);
    const redundant = [...stems].filter(([key, members]) => {
      const ruled = ruleName(members, fitsEveryPhone);
      return members.every((module) => ruled?.get(module.code) === curatedName(module.title)) && SHORT_NAME_TABLE[key];
    });
    expect(redundant.map(([key]) => key)).toEqual([]);
  });
});
