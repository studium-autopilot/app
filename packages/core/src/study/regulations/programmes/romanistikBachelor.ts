/**
 * The rules of the B.A. Französisch, Italienisch and Spanisch as Hauptfach and Nebenfach over the whole study, next to their
 * twelve part catalogs: PO 2022 under the KRPO 2021, and the Besondere Teile of 2012 as amended in 2016, which their students
 * keep until 31.03.2028, under the Fachbereich Neuphilologie's general part of 2017. The three languages have the same rules on
 * their own pages of the Amtliche Bekanntmachungen (read 01.01.2027). No ordinance sets a semester for all exams. Every
 * Fachnote's `cut` is null: KRPO § 35 Abs. 3 S. 2 cites only § 19 Abs. 3 S. 2, and AT § 29 Abs. 2 states the cut for the
 * Bachelorgesamtnote (gap `gradeTruncation`).
 */
import type { StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ABROAD =
  "https://uni-tuebingen.de/fakultaeten/philosophische-fakultaet/fachbereiche/neuphilologie/romanisches-seminar/studium/studium-im-ausland/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const KRPO = ordinance("KRPO 2021", 2021);
const AT = ordinance("AT B.A. Neuphilologie 2017", 2017);
const KRPO_GRADE = { ...KRPO, ref: "§ 35 Abs. 3 S. 2, § 19 Abs. 3 S. 3", page: "S. 109, 101" };
const AT_GRADE = [
  { ...AT, ref: "§ 29 Abs. 2", page: "S. 192" },
  { ...AT, ref: "§ 22 Abs. 3 S. 2", page: "S. 187" },
];

/** Each language's pages of the paragraphs cited, and the day the Romanisches Seminar takes Erasmus applications until. */
interface Language {
  name: string;
  slug: string;
  code: "FRA" | "ITA" | "SPA";
  erasmus: { months: readonly [number]; day: number; where: string };
  major: { from: string; until: string; additional: string; abroad: string; exams: string };
  minor: { from: string; additional: string };
  old: { from: string; admission: string; major: string; minor: string };
}

const LANGUAGES: readonly Language[] = [
  {
    name: "Französisch",
    slug: "franzoesisch",
    code: "FRA",
    erasmus: { months: [2], day: 15, where: "Frankreich, Belgien und die Schweiz" },
    major: { from: "S. 335", until: "S. 336", additional: "S. 332", abroad: "S. 333", exams: "S. 335" },
    minor: { from: "S. 340", additional: "S. 338" },
    old: { from: "S. 684", admission: "S. 683", major: "S. 683", minor: "S. 684" },
  },
  {
    name: "Italienisch",
    slug: "italienisch",
    code: "ITA",
    erasmus: { months: [1], day: 20, where: "Italien" },
    major: { from: "S. 350", until: "S. 351", additional: "S. 347", abroad: "S. 348", exams: "S. 350" },
    minor: { from: "S. 355", additional: "S. 353" },
    old: { from: "S. 692", admission: "S. 691", major: "S. 691 f.", minor: "S. 692" },
  },
  {
    name: "Spanisch",
    slug: "spanisch",
    code: "SPA",
    erasmus: { months: [2], day: 15, where: "Spanien" },
    major: { from: "S. 361", until: "S. 361", additional: "S. 358", abroad: "S. 359", exams: "S. 361" },
    minor: { from: "S. 366", additional: "S. 364" },
    old: { from: "S. 696", admission: "S. 695", major: "S. 695", minor: "S. 696" },
  },
];

const additional = (part: "Hauptfachs" | "Nebenfachs", bt: ReturnType<typeof ordinance>, page: string) => ({
  maxEcts: 60,
  wording: `zusätzliche CP aus den Modulen des ${part}, nicht in den Noten`,
  sources: [
    { ...bt, ref: "§ 2 Abs. 3", page },
    { ...KRPO, ref: "§ 2 Abs. 5", page: "S. 92" },
  ],
});

function rulesOf({ name, slug, code, erasmus, major, minor, old }: Language): StudyRules[] {
  const BT = ordinance(`BT Hauptfach ${name} 2022`, 2022);
  const BT_MINOR = ordinance(`BT Nebenfach ${name} 2022`, 2022);
  const BT_2016 = ordinance(`BT B.A. ${name} 2012, Änderung 2016`, 2016);
  const until2028 = (ref: string, page: string, bt: typeof BT) => ({
    name: "PO 2016",
    from: "WS 2016/17" as const,
    until: "2028-03-31",
    sources: [
      { ...BT_2016, ref: "Art. 2 S. 2", page: old.from },
      { ...bt, ref, page },
    ],
  });
  return [
    {
      catalogId: `hf-${slug}-po2022`,
      po: {
        name: "PO 2022",
        from: "WS 2022/23",
        until: null,
        sources: [{ ...BT, ref: "§ 14 S. 2", page: major.from }],
      },
      procedure: "krpo2021-uni",
      allExamsBy: null,
      trackChoice: null,
      thesis: {
        admission: {
          wording: `48 CP aus ${code}_BA_FWE, L I, L II, S I, S II, P I und P II`,
          ects: 48,
          sources: [
            { ...BT, ref: "§ 12", page: major.exams },
            { ...KRPO, ref: "§ 29", page: "S. 107" },
          ],
        },
        allocation: null,
      },
      abroadApplication: {
        studySemester: 3,
        months: erasmus.months,
        day: erasmus.day,
        wording: `Erasmus für ${erasmus.where} beim Romanischen Seminar, für das folgende Studienjahr. Mindestens drei Monate in einem Land der Zielsprache sind Pflicht, empfohlen vom 3. bis 5. Fachsemester`,
        sources: [
          { doc: "Romanisches Seminar", ref: "Studium im Ausland", kind: "website", url: ABROAD },
          { ...BT, ref: "§ 5 Abs. 3", page: major.abroad },
        ],
      },
      grade: {
        wording: "Fachgesamtnote: Schnitt aller benoteten Module nach CP, mit der Bachelorarbeit",
        decimals: 2,
        cut: null,
        sources: [{ ...BT, ref: "§ 13", page: major.exams }, KRPO_GRADE],
      },
      additional: additional("Hauptfachs", BT, major.additional),
    },
    {
      catalogId: `nf-${slug}-po2022`,
      po: {
        name: "PO 2022",
        from: "WS 2022/23",
        until: null,
        sources: [{ ...BT_MINOR, ref: "§ 10 S. 2", page: minor.from }],
      },
      procedure: "krpo2021-uni",
      allExamsBy: null,
      trackChoice: null,
      thesis: null,
      abroadApplication: null,
      grade: {
        wording: "Fachgesamtnote: Schnitt aller benoteten Module nach CP",
        decimals: 2,
        cut: null,
        sources: [{ ...BT_MINOR, ref: "§ 9", page: minor.from }, KRPO_GRADE],
      },
      additional: additional("Nebenfachs", BT_MINOR, minor.additional),
    },
    {
      catalogId: `hf-${slug}-po2016`,
      po: until2028("§ 14 S. 3", major.until, BT),
      procedure: "at-neuphil-ba-2017",
      allExamsBy: null,
      trackChoice: null,
      thesis: {
        admission: {
          wording: `${code}_BA_LKW I und II, SW I und II sowie SP I und II`,
          ects: null,
          sources: [
            { ...BT_2016, ref: "§ 8", page: old.admission },
            { ...AT, ref: "§ 23 Nr. 4", page: "S. 188" },
          ],
        },
        allocation: null,
      },
      abroadApplication: null,
      grade: {
        wording:
          "Fachnote: 20 % Bachelorarbeit, 80 % Schnitt der übrigen benoteten Module nach CP, ohne LKW I, SW I und SP I; LKW III und SW III zählen doppelt",
        decimals: 2,
        cut: null,
        sources: [{ ...BT_2016, ref: "§ 10 Abs. 1", page: old.major }, ...AT_GRADE],
      },
      additional: null,
    },
    {
      catalogId: `nf-${slug}-po2016`,
      po: until2028("§ 10 S. 3", minor.from, BT_MINOR),
      procedure: "at-neuphil-ba-2017",
      allExamsBy: null,
      trackChoice: null,
      thesis: null,
      abroadApplication: null,
      grade: {
        wording: "Fachnote: Schnitt von LKW II, SW II, SP II und VT nach CP",
        decimals: 2,
        cut: null,
        sources: [{ ...BT_2016, ref: "§ 10 Abs. 2", page: old.minor }, ...AT_GRADE],
      },
      additional: null,
    },
  ];
}

export const ROMANISTIK_BACHELOR_RULES: readonly StudyRules[] = LANGUAGES.flatMap(rulesOf);
