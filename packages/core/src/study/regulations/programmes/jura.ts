/**
 * The rules of the Juristische Fakultät's Bachelor-Nebenfach Rechtswissenschaft over the whole study, next to its catalog, under
 * its own general part (`generalPartsJura.ts`). Each rule with its paragraph and the page of AmtlBek 2020 Nr. 3 (AT S. 38–53, BT
 * S. 54–59); what no source says is null.
 */
import { AMTLBEK_2020 } from "../generalPartsJura";
import type { StudyRules } from "../types";

const AT = { doc: "AT Nebenfach Rechtswissenschaft 2020", kind: "ordinance" as const, url: AMTLBEK_2020 };
const BT = { doc: "BT Nebenfach Rechtswissenschaft 2020", kind: "ordinance" as const, url: AMTLBEK_2020 };

export const JURA_RULES: readonly StudyRules[] = [
  {
    catalogId: "nf-rechtswissenschaft-po2020",
    // The 2007 ordinance names no end date but isn't bundled: no source shows students still under it, anyone who began before SS 2020
    // is at least in their 15th Fachsemester in WS 2026/27, and AT § 31 S. 3–6 / BT § 11 S. 3–6 say of them only how they switch.
    po: {
      name: "PO 2020",
      from: "SS 2020",
      until: null,
      sources: [
        { ...BT, ref: "§ 11 S. 2", page: "S. 59" },
        { ...AT, ref: "§ 31 S. 2", page: "S. 52" },
      ],
    },
    procedure: "jura-nf2020",
    allExamsBy: {
      studySemester: 10,
      wording: "später, wer die Fristüberschreitung nicht zu vertreten hat",
      sources: [{ ...AT, ref: "§ 1 Abs. 7", page: "S. 39" }],
    },
    trackChoice: {
      studySemester: 1,
      wording:
        "Profil (Zivilrecht, Strafrecht oder Öffentliches Recht) mit Studienbeginn dem Prüfungsamt anzeigen; Leistungen davor zählen nicht",
      sources: [{ ...BT, ref: "§ 3 Abs. 1", page: "S. 55" }],
    },
    thesis: null,
    abroadApplication: null,
    grade: {
      wording:
        "In Punkten: Einführungsmodul 10 %, Basismodul 16 %, Aufbaumodul 20 %, Vertiefungsmodul 30 %, im Wahlpflichtbereich ein großes Modul 24 % oder ein kleines Modul und Grundlagen des Rechts (Zivilrecht 12 und 12 %, Strafrecht 14 und 10 %, Öffentliches Recht 16 und 8 %)",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT, ref: "§ 10", page: "S. 59" },
        { ...AT, ref: "§ 23 Abs. 2 mit § 18 Abs. 3 S. 2", page: "S. 47, 49" },
      ],
      // The Bachelor-Gesamtnote is the Hauptfach's ordinance's to form, and the only table from Punkte to grades doesn't say when
      // it applies: why a degree with this part has none (docs/study-model.md › Grade scales).
      inDegree: {
        sources: [
          { ...AT, ref: "§ 23 Abs. 1 S. 2", page: "S. 49" },
          { ...AT, ref: "§ 18 Abs. 5", page: "S. 47" },
        ],
      },
    },
    // Neither part says anything about CP beyond the 60.
    additional: null,
  },
];
