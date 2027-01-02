/**
 * The rules of the Fachbereich Geowissenschaften's programmes at the Schnarrenbergstraße over the whole study, next to their
 * catalogs: the B.Sc. Geowissenschaften, Umweltnaturwissenschaften and Geoökologie and the English-taught M.Sc. Geowissenschaften,
 * Applied & Environmental Geoscience and Geoökologie. Taken from the Besondere Teile (AmtlBek 2021 Nr. 17, the Bachelors as amended
 * in Nr. 24) and the Rahmenordnungen 2021, each with its paragraph and page; what no source says is null. The Besondere Teile set
 * no withdrawal, retake or certificate rule of their own.
 * `cut` is null as for every Rahmenordnung programme (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";

const SATZUNGEN =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/studium/satzungen/";
const STUDIENGAENGE =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/geowissenschaften/studium/studiengaenge/";
const AMTLBEK_2021 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/";
const BRPO = { doc: "BRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };
const MRPO = { doc: "MRPO 2021", kind: "ordinance" as const, url: AMTLBEK_2021 };

/** One date a year, after which the stay can begin in the winter or the summer semester. */
const abroadApplication = (studySemester: number): StudyRules["abroadApplication"] => ({
  studySemester,
  months: [2],
  day: 15,
  wording:
    "Erasmus und CIVIS: bis 15. Februar beim Fachbereich, einmal im Jahr für Winter- und Sommersemester, mit Bewerbungsbogen, Motivationsschreiben und Modulliste",
  sources: [
    {
      doc: "Erasmus+ Geo- und Umweltnaturwissenschaften",
      kind: "website",
      url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/geowissenschaften/studium/international-1/erasmus-geo-und-umweltnaturwissenschaften/",
      ref: "Informationen Auslandssemester 2025, Bewerbung im Fachbereich",
    },
  ],
});

/** What differs between the Bachelors, whose Besondere Teile share their wording from § 9 on: the pages and the office's dates. */
interface Bachelor {
  catalogId: string;
  subject: string;
  /** Under `SATZUNGEN` and under `STUDIENGAENGE`. */
  ordinance: string;
  information: string;
  pages: { additional: string; thesis: string; deadline: string; grade: string; po: string; amendment: string };
  /** The paragraph of the amendment that took the Studium Professionale out of the grade (Art. 1). */
  gradeAmendment: string;
  thesisRegistration: string;
}

function bachelor(programme: Bachelor): StudyRules {
  const { catalogId, subject, pages } = programme;
  const url = SATZUNGEN + programme.ordinance;
  const bt = { doc: `BT B.Sc. ${subject} 2021`, kind: "ordinance" as const, url };
  const amendment = { doc: `BT B.Sc. ${subject} (Änderung 2021)`, kind: "ordinance" as const, url };
  return {
    catalogId,
    po: {
      name: "PO 2021",
      from: "WS 2021/22",
      until: null,
      sources: [
        { ...bt, ref: "§ 13 S. 2", page: pages.po },
        { ...amendment, ref: "Art. 2 S. 2", page: pages.amendment },
      ],
    },
    procedure: "brpo2021-uni",
    allExamsBy: {
      studySemester: 9,
      sources: [
        { ...bt, ref: "§ 11 S. 1", page: pages.deadline },
        { ...bt, ref: "§ 11 S. 2", page: pages.deadline },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: `Alle Module, die die Modultabelle bis einschließlich zum 5. Fachsemester vorsieht, außer B 603, B 604 und B 605. Antrag auf Zulassung bis 31.3. für das SoSe, bis 30.9. für das WiSe; Bachelorarbeit anmelden ${programme.thesisRegistration}; mündliche Prüfung anmelden bis 20.1. für das SoSe, bis 15.7. für das WiSe`,
        ects: null,
        sources: [
          { ...bt, ref: "§ 9", page: pages.thesis },
          {
            doc: `Informationen für Studierende B.Sc. ${subject}`,
            kind: "website",
            url: STUDIENGAENGE + programme.information,
            ref: "Anmeldung zu Bachelorprüfung und Bachelorarbeit",
          },
        ],
      },
      allocation: null,
    },
    // For the 5th, the handbooks' semester for a stay abroad.
    abroadApplication: abroadApplication(3),
    grade: {
      wording:
        "40 % das Abschlussmodul (Bachelorarbeit und mündliche Prüfung), 60 % der Schnitt aller übrigen benoteten Module nach CP gewichtet; B 101, B 102, B 103 und B 202 zählen mit der Hälfte ihrer CP",
      decimals: 2,
      cut: null,
      sources: [
        { ...bt, ref: "§ 12 S. 1", page: pages.grade },
        { ...bt, ref: "§ 12 S. 2", page: pages.grade },
        { ...amendment, ref: programme.gradeAmendment, page: pages.amendment },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: 60,
      wording: "nur Module des Studiengangs",
      sources: [
        { ...bt, ref: "§ 2 Abs. 3 S. 1", page: pages.additional },
        { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" },
      ],
    },
  };
}

/** What differs between the Masters, whose Besondere Teile share their wording from § 9 on. */
interface Master {
  catalogId: string;
  subject: string;
  ordinance: string;
  pages: { additional: string; start: string; thesis: string; deadline: string; grade: string; po: string };
  /** The subjects § 10 S. 2 wants credits in, from the Bachelor's or the Master's. */
  foundations: string;
}

function master(programme: Master): StudyRules {
  const { catalogId, pages } = programme;
  const bt = {
    doc: `BT M.Sc. ${programme.subject} 2021`,
    kind: "ordinance" as const,
    url: SATZUNGEN + programme.ordinance,
  };
  return {
    catalogId,
    po: { name: "PO 2021", from: "WS 2021/22", until: null, sources: [{ ...bt, ref: "§ 14 S. 2", page: pages.po }] },
    procedure: "mrpo2021-uni",
    allExamsBy: {
      studySemester: 7,
      sources: [
        { ...bt, ref: "§ 11 S. 1", page: pages.deadline },
        { ...bt, ref: "§ 11 S. 2", page: pages.deadline },
      ],
    },
    trackChoice: null,
    thesis: {
      admission: {
        wording: `Mindestens 54 CP, darunter alle Module des Pflichtbereichs und der gewählten Vertiefungsrichtung, frühestens zu Beginn des zweiten Studienjahres; dazu CP aus Bachelor oder Master in ${programme.foundations}; fehlende kann der Prüfungsausschuss bis zur Anmeldung nachholen lassen`,
        ects: 54,
        sources: [
          { ...bt, ref: "§ 9 Abs. 2 S. 2", page: pages.start },
          { ...bt, ref: "§ 10", page: pages.thesis },
        ],
      },
      allocation: null,
    },
    // A stay in the second year needs the date in the first.
    abroadApplication: abroadApplication(1),
    grade: {
      wording: "Schnitt aller benoteten Module nach CP gewichtet",
      decimals: 2,
      cut: null,
      sources: [
        { ...bt, ref: "§ 12", page: pages.grade },
        { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" },
      ],
    },
    additional: {
      maxEcts: 60,
      wording: "nur Module des Studiengangs",
      sources: [
        { ...bt, ref: "§ 3 Abs. 3 S. 1", page: pages.additional },
        { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" },
      ],
    },
  };
}

const THESIS_BY_SEMESTER_START = "bis 31.3. für das SoSe, bis 30.9. für das WiSe";

export const GEOWISSENSCHAFTEN_RULES: readonly StudyRules[] = [
  bachelor({
    catalogId: "bsc-geowissenschaften-po2021",
    subject: "Geowissenschaften",
    ordinance: "geowissenschaften-bsc/",
    information: "geowissenschaften/bsc-geowissenschaften/informationen-fuer-studierende/",
    pages: {
      additional: "S. 465",
      thesis: "S. 468",
      deadline: "S. 468",
      grade: "S. 468",
      po: "S. 469",
      amendment: "S. 592",
    },
    gradeAmendment: "Art. 1 Nr. 2",
    thesisRegistration: THESIS_BY_SEMESTER_START,
  }),
  bachelor({
    catalogId: "bsc-umweltnaturwissenschaften-po2021",
    subject: "Umweltnaturwissenschaften",
    ordinance: "umweltnaturwissenschaften-bsc/",
    information: "umweltnaturwissenschaften/informationen-fuer-studierende/",
    pages: {
      additional: "S. 477",
      thesis: "S. 480",
      deadline: "S. 480",
      grade: "S. 480",
      po: "S. 481",
      amendment: "S. 594",
    },
    gradeAmendment: "Art. 1 Nr. 3",
    thesisRegistration: THESIS_BY_SEMESTER_START,
  }),
  bachelor({
    catalogId: "bsc-geooekologie-po2021",
    subject: "Geoökologie",
    ordinance: "geooekologie-bsc/",
    information: "geooekologie/bsc-geooekologie/informationen-fuer-studierende/",
    pages: {
      additional: "S. 471",
      thesis: "S. 474",
      deadline: "S. 474",
      grade: "S. 474",
      po: "S. 475",
      amendment: "S. 593",
    },
    gradeAmendment: "Art. 1 Nr. 2",
    thesisRegistration: "bis 15.7. im SoSe, bis 15.1. im WiSe",
  }),
  master({
    catalogId: "msc-geowissenschaften-po2021",
    subject: "Geowissenschaften",
    ordinance: "geowissenschaften-msc/",
    pages: {
      additional: "S. 484",
      start: "S. 486",
      thesis: "S. 486",
      deadline: "S. 487",
      grade: "S. 487",
      po: "S. 487",
    },
    foundations: "Mathematik, Physik, Chemie, Geologie, Mineralogie und Erdgeschichte/Paläontologie (je mindestens 6)",
  }),
  master({
    catalogId: "msc-applied-environmental-geoscience-po2021",
    subject: "Applied & Environmental Geoscience",
    ordinance: "aeg-msc/",
    pages: {
      additional: "S. 497",
      start: "S. 500",
      thesis: "S. 500",
      deadline: "S. 500",
      grade: "S. 500",
      po: "S. 501",
    },
    foundations: "Mathematik, Physik, Chemie und Geologie (je mindestens 6)",
  }),
  master({
    catalogId: "msc-geooekologie-po2021",
    subject: "Geoökologie",
    ordinance: "geooekologie-msc/",
    pages: {
      additional: "S. 491",
      start: "S. 493",
      thesis: "S. 493",
      deadline: "S. 494",
      grade: "S. 494",
      po: "S. 494",
    },
    foundations:
      "Mathematik, Physik, Geologie, organismischer Biologie, Bodenkunde, Hydrologie/Klimatologie, Ökologie und Datenanalyse/Modellierung/GIS (je mindestens 6), Chemie (12), Mikrobiologie und Umweltchemie (je 3) und 15 Geländetage",
  }),
];
