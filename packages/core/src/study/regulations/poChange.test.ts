import { describe, expect, it } from "vitest";
import { catalogOf } from "../catalog/degree";
import { familyOf } from "../catalog/poChoice";
import { PROGRAMMES, type ProgrammeId } from "../catalog/registry";
import { calendar, profile, studyData } from "../testFixtures";
import { studyProgress } from "../view/progress";
import { openPoChanges } from "./partRules";
import { studyRulesOf } from "./registry";

const MARCH = "2027-03-31";
const SEPTEMBER = "2027-09-30";

/** Old PO: last day for the request, the PO it leads to, and where the transition clause stands (read 02.01.2027). */
const CHANGES: readonly (readonly [string, string, string, string, string])[] = [
  ["hf-allgemeine-rhetorik-po2023", MARCH, "PO 2026", "§ 13 S. 3-7", "S. 14"],
  ["hf-allgemeine-rhetorik-po2019", MARCH, "PO 2026", "§ 13 S. 3-7", "S. 14"],
  ["nf-allgemeine-rhetorik-po2023", MARCH, "PO 2026", "§ 10 S. 3-7", "S. 18"],
  ["nf-allgemeine-rhetorik-po2019", MARCH, "PO 2026", "§ 10 S. 3-7", "S. 18"],
  ["bed-sport-po2015", MARCH, "PO 2026", "§ 10 S. 3-7", "S. 34"],
  ["bsc-sportwissenschaft-gesundheitsfoerderung-po2018", MARCH, "PO 2026", "§ 17 S. 3-7", "S. 50 f."],
  ["bsc-sportwissenschaft-sportmanagement-po2018", MARCH, "PO 2026", "§ 17 S. 3-7", "S. 50 f."],
  ["bsc-sportwissenschaft-medien-und-kommunikation-po2018", MARCH, "PO 2026", "§ 17 S. 3-7", "S. 50 f."],
  ["bsc-psychologie-po2021", MARCH, "PO 2026", "Art. 2 S. 3-7", "S. 71"],
  ["bsc-psychologie-polyvalent-po2021", MARCH, "PO 2026", "Art. 2 S. 3-7", "S. 75"],
  ["hf-medienwissenschaft-po2019", MARCH, "PO 2026", "§ 15 S. 3-7", "S. 90"],
  ["ma-medienwissenschaft-po2019", MARCH, "PO 2026", "§ 12 S. 3-7", "S. 95"],
  ["nf-medienwissenschaft-po2019", MARCH, "PO 2026", "§ 10 S. 3-7", "S. 99"],
  ["hf-philosophie-po2021", SEPTEMBER, "PO 2026", "§ 19 S. 3-7", "S. 217"],
  ["nf-philosophie-po2021", MARCH, "PO 2026", "§ 16 S. 3-7", "S. 223"],
  ["bed-philosophie-ethik-po2015", MARCH, "PO 2026", "§ 13 S. 3-7", "S. 227 f."],
  ["med-philosophie-ethik-po2018", MARCH, "PO 2026", "§ 13 S. 3-7", "S. 250 f."],
  ["msc-biochemistry-po2012", MARCH, "PO 2026 (M.Sc. Advanced Biochemistry)", "§ 15 S. 3-7", "S. 343"],
  ["hf-empirische-kulturwissenschaft-po2018", SEPTEMBER, "PO 2025", "§ 13 S. 3-7", "S. 56"],
  ["nf-empirische-kulturwissenschaft-po2018", SEPTEMBER, "PO 2025", "§ 9 S. 3-7", "S. 59 f."],
];
const catalog = (programme: string, ...others: string[]) =>
  catalogOf({
    programme: programme as ProgrammeId,
    ...(others.length ? { parts: [programme, ...others] as ProgrammeId[] } : {}),
  });

describe("the last day to ask for the next PO", () => {
  it.each(CHANGES)("is the one the new PO's transition clause sets: %s", (id, date, to, ref, page) => {
    expect(studyRulesOf(id)?.po.changeBy).toMatchObject({
      date,
      to,
      sources: [{ ref, page, kind: "ordinance" }, ...rest(id)],
    });
  });

  it("is set for no other programme, so none shows a day nobody read", () => {
    const known = CHANGES.map(([id]) => id);
    expect(
      PROGRAMMES.filter(({ po }) => po.changeBy)
        .map(({ id }) => id)
        .sort(),
    ).toEqual([...known].sort());
  });

  it("leads to the family's newest PO, before the old one ends, and names the PO in between", () => {
    for (const [id] of CHANGES) {
      const pos = familyOf(id as ProgrammeId)!.pos;
      const { po } = pos.find((programme) => programme.id === id)!;
      const change = po.changeBy!;
      const [newest] = pos;
      expect(change.to.startsWith(newest!.po.name), id).toBe(true);
      expect(newest!.po.until, id).toBeNull();
      expect(po.until! > change.date, id).toBe(true);
      const between = pos
        .slice(
          1,
          pos.findIndex((programme) => programme.id === id),
        )
        .map((p) => p.po);
      expect(change.via ? [change.via] : [], id).toEqual(between.map(({ name, until }) => ({ name, until })));
    }
  });

  it("has a form only where the office's page has one: B.Sc. Sportwissenschaft", () => {
    const withForm = CHANGES.map(([id]) => id).filter((id) => studyRulesOf(id)?.po.changeBy?.form);
    expect(withForm).toHaveLength(3);
    for (const id of withForm) expect(id).toMatch(/^bsc-sportwissenschaft-/);
  });
});

describe("openPoChanges", () => {
  const days = (of: ReturnType<typeof catalog>, today: string) =>
    openPoChanges(of, today).map(({ po, change, part }) => [part, po.name, change.date]);

  it("gives each part's own day in a degree made of parts, to its last day", () => {
    const both = catalog("hf-philosophie-po2021", "nf-allgemeine-rhetorik-po2023");
    expect(days(both, MARCH)).toEqual([
      [0, "PO 2021", SEPTEMBER],
      [1, "PO 2023", MARCH],
    ]);
    expect(days(both, "2027-04-01")).toEqual([[0, "PO 2021", SEPTEMBER]]);
    expect(days(both, "2027-10-01")).toEqual([]);
  });

  it("finds the Nebenfach's beside a Hauptfach under its newest PO, and a Lehramt's second subject's", () => {
    expect(days(catalog("hf-philosophie-po2026", "nf-allgemeine-rhetorik-po2023"), MARCH)).toEqual([
      [1, "PO 2023", MARCH],
    ]);
    const lehramt = catalog("bed-deutsch-po2022", "bed-sport-po2015", "bed-bildungswissenschaften-po2015");
    expect(days(lehramt, MARCH)).toEqual([[1, "PO 2015", MARCH]]);
  });

  it("has no part for a whole programme, and nothing under the newest PO", () => {
    expect(days(catalog("bsc-psychologie-po2021"), MARCH)).toEqual([[undefined, "PO 2021", MARCH]]);
    expect(days(catalog("bsc-psychologie-po2026"), MARCH)).toEqual([]);
  });

  it("is a step of each part on the path", () => {
    const data = studyData({
      catalog: catalog("hf-philosophie-po2021", "nf-allgemeine-rhetorik-po2023"),
      calendar,
      profile: profile({ studyStart: "WS 2025/26", track: "standard" }),
    });
    const steps = (today: string) =>
      studyProgress(data, today)
        .milestones.filter((m) => m.kind === "poChange")
        .map(({ part, date, done }) => [part, date, done]);
    expect(steps("2027-01-02")).toEqual([
      [1, MARCH, null],
      [0, SEPTEMBER, null],
    ]);
    expect(steps("2027-04-01")).toEqual([[0, SEPTEMBER, null]]);
  });
});

/** What else a change cites: the office's form, or the clause that puts a PO in between. */
function rest(id: string): object[] {
  if (id.startsWith("bsc-sportwissenschaft-")) return [{ kind: "website" }];
  if (id === "hf-allgemeine-rhetorik-po2019") return [{ ref: "§ 16 S. 3-7", page: "S. 636" }];
  if (id === "nf-allgemeine-rhetorik-po2019") return [{ ref: "§ 12 S. 3-7", page: "S. 698" }];
  return [];
}
