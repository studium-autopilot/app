/**
 * The forms of module codes the bundled catalogs use, one entry per form, with the department whose handbook prints it. A code is
 * one module in every catalog: a form here only says what a code may look like, never
 * which module it is. A department adds its forms with the catalogs that use them, in a file of its own under `codeShapes/`
 * (one per group of catalogs, so two pull requests never write the same file), spread into `CODE_SHAPES` here.
 */
import { ANGLISTIK_2016_SHAPES } from "./codeShapes/anglistik2016";
import { ASTRO_PARTICLE_SHAPES } from "./codeShapes/astroParticle";
import { CHEMIE_MASTER_SHAPES } from "./codeShapes/chemieMaster";
import { DEUTSCH_OLD_SHAPES } from "./codeShapes/deutschOld";
import { DEUTSCH_SHAPES } from "./codeShapes/deutsch";
import { EAS_SHAPES } from "./codeShapes/eas";
import { EKW_2018_SHAPES } from "./codeShapes/ekw2018";
import { EKW_SHAPES } from "./codeShapes/ekw";
import { ENGLISCH_BIWI_SHAPES } from "./codeShapes/englischBiwi";
import { ERZIEHUNGSWISSENSCHAFT_NF_2018_SHAPES } from "./codeShapes/erziehungswissenschaftNf2018";
import { EVTHEOL_SHAPES } from "./codeShapes/evtheol";
import { GEOWISSENSCHAFTEN_SHAPES } from "./codeShapes/geowissenschaften";
import { GESCHICHTE_SHAPES } from "./codeShapes/geschichte";
import { INTERNATIONALE_LITERATUREN_SHAPES } from "./codeShapes/internationaleLiteraturen";
import { KOGNITIONSWISSENSCHAFT_MASTER_SHAPES } from "./codeShapes/kognitionswissenschaftMaster";
import { KOREANISTIK_SHAPES } from "./codeShapes/koreanistik";
import { KUNSTGESCHICHTE_SHAPES } from "./codeShapes/kunstgeschichte";
import { LA_BIOLOGIE_SHAPES } from "./codeShapes/laBiologie";
import { LA_CHEMIE_SHAPES } from "./codeShapes/laChemie";
import { LA_INFORMATIK_SHAPES } from "./codeShapes/laInformatik";
import { LA_ISLAM_SHAPES } from "./codeShapes/laIslam";
import { LA_KATH_THEOL_SHAPES } from "./codeShapes/laKathTheol";
import { LA_LATEIN_SHAPES } from "./codeShapes/laLatein";
import { LA_MATHEMATIK_SHAPES } from "./codeShapes/laMathematik";
import { LA_NWT_SHAPES } from "./codeShapes/laNwt";
import { LA_PHYSIK_SHAPES } from "./codeShapes/laPhysik";
import { LA_ROMANISTIK_SHAPES } from "./codeShapes/laRomanistik";
import { LA_SPORT_SHAPES } from "./codeShapes/laSport";
import { MATHEMATIK_SHAPES } from "./codeShapes/mathematik";
import { MEDIENWISSENSCHAFT_SHAPES } from "./codeShapes/medienwissenschaft";
import { NANO_SCIENCE_SHAPES } from "./codeShapes/nanoScience";
import { NEBENFAECHER_WISO_SHAPES } from "./codeShapes/nebenfaecherWiso";
import { NF_RECHTSWISSENSCHAFT_SHAPES } from "./codeShapes/nfRechtswissenschaft";
import { PHILOSOPHIE_SHAPES } from "./codeShapes/philosophie";
import { POLITIK_2018_SHAPES } from "./codeShapes/politik2018";
import { POLITIK_2019_SHAPES } from "./codeShapes/politik2019";
import { POLITIK_SHAPES } from "./codeShapes/politik";
import { RHETORIK_SHAPES } from "./codeShapes/rhetorik";
import { SOZIOLOGIE_2018_SHAPES } from "./codeShapes/soziologie2018";
import { SOZIOLOGIE_SHAPES } from "./codeShapes/soziologie";
import { SPORT_BACHELOR_SHAPES } from "./codeShapes/sportBachelor";
import { UFG_SHAPES } from "./codeShapes/ufg";
export interface CodeShape {
  /** The department whose handbook prints these codes (the catalogs' `department`). */
  department: string;
  /** The code without anchors, as a regular expression source. */
  pattern: string;
  /**
   * Distinctive enough to be found in any title (ILIAS, Alma, a deadline) without knowing the student's catalog. A short or
   * generic form (`OC1`, `MA-01`) is `false`: such a code counts in a title only where the student's own catalog has it.
   */
  inText: boolean;
  /** Codes of this form, checked by the tests. */
  examples: readonly string[];
}

export const CODE_SHAPES: readonly CodeShape[] = [
  {
    // 1–4 capital letters, then a digit and two more characters (digits, or X for an elective slot), optionally a capital letter
    // for a sub-module: B110, SQ100, DS320, BA302, B3X1, E371A. Every Bachelor and the Lehramt, and most Master modules. "APP" belongs
    // to the M.Sc. Astro and Particle Physics (APP101, `codeShapes/astroParticle.ts`): the central data must not be keyed by it.
    department: "wiwi",
    pattern: "(?!APP)[A-Z]{1,4}[0-9][0-9X]{2}[A-Z]?",
    inText: true,
    examples: ["B110", "SQ100", "DS320", "BA302", "B3X1", "E371A"],
  },
  {
    // The Master handbook's colloquia and theses (CM5_02, MA5_02) and the Weltethos-Institut's modules (WE4_01).
    department: "wiwi",
    pattern: "(?:CM|MA)5_[0-9]{2}|WE4_[0-9]{2}",
    inText: true,
    examples: ["CM5_02", "MA5_10", "WE4_01"],
  },
  {
    // M.Sc. Quantitative Data Science Methods: QDS-FO1, QDS-EC1a, the thesis QDS-MT.
    department: "wiwi",
    pattern: "QDS-(?:[A-Z]{2}[0-9]{1,2}[a-z]?|MT)",
    inText: true,
    examples: ["QDS-FO1", "QDS-EC1a", "QDS-EC10", "QDS-MT"],
  },
  {
    // M.A. Deutsche Literatur (Deutsches Seminar): DLT-MA-01 to DLT-MA-10.
    department: "germanistik",
    pattern: "DLT-MA-[0-9]{2}",
    inText: true,
    examples: ["DLT-MA-01", "DLT-MA-10"],
  },
  {
    // M.A. English Literatures and Cultures (Englisches Seminar), printed with a space: ELC-MA 01.
    department: "anglistik",
    pattern: "ELC-MA [0-9]{2}",
    inText: true,
    examples: ["ELC-MA 01", "ELC-MA 09"],
  },
  {
    // M.A. Literatur- und Kulturtheorie (Fachbereich Neuphilologie): LKT-MA-01.
    department: "neuphilologie",
    pattern: "LKT-MA-[0-9]{2}",
    inText: true,
    examples: ["LKT-MA-01", "LKT-MA-09"],
  },
  {
    // M.A. Medienwissenschaft: PO 2026's MEWI-MA-1, and PO 2019's generic M1 … M9 and its profiles' M5-I … M7-II under the
    // prefix MEW-. M5, M6 and M7 exist only as their halves, so MEW-M5 alone is no code; nor is a Roman numeral the handbook
    // doesn't print (MEW-M5-III), never its front part.
    department: "medienwissenschaft",
    pattern: "MEWI-MA-[1-9]|MEW-M(?:[5-7]-II?|[1-489])(?!-[IVX])",
    inText: true,
    examples: ["MEWI-MA-1", "MEWI-MA-9", "MEW-M1", "MEW-M5-I", "MEW-M7-II"],
  },
  {
    // The Philosophische Fakultät's Profillinie Digital Humanities, one module set for every Master that offers it: MA-DiHu-01.
    department: "phil",
    pattern: "MA-DiHu-0[1-3]",
    inText: true,
    examples: ["MA-DiHu-01", "MA-DiHu-03"],
  },
  {
    // Computerlinguistik at the Seminar für Sprachwissenschaft: ISCL-BA-01, ISCL-MA-07, and the B.A.'s general linguistics
    // modules ASW-BA-04.
    department: "sprachwissenschaft",
    pattern: "(?:ISCL-(?:BA|MA)|ASW-BA)-[0-9]{2}",
    inText: true,
    examples: ["ISCL-BA-01", "ISCL-BA-12", "ASW-BA-04", "ISCL-MA-07"],
  },
  ...DEUTSCH_OLD_SHAPES,
  ...DEUTSCH_SHAPES,
  ...EVTHEOL_SHAPES,
  ...GESCHICHTE_SHAPES,
  ...INTERNATIONALE_LITERATUREN_SHAPES,
  ...PHILOSOPHIE_SHAPES,
  ...RHETORIK_SHAPES,
  {
    // The Psychologie Bachelors' modules (PSYALG1, PSYWISS2, PSYLABPRAK) and the polyvalent Bachelor's own (PPSYPRAK1), listed
    // one by one: a bare `PSY[A-Z]+` would take an upper-case "PSYCHOLOGIE" in a title for a code.
    department: "psychologie",
    pattern:
      "PSY(?:ALG[12]|BIO|SOZ|ENTW|PERS|VERT[12]?|WISS[12]|STA[12]|EXP[12]|MET|VDIAG|PAED|WIRT|WKM|V(?:WKM|WIRT|PAED)|DIG[12]|THEO|LABPRAK|WAHL|PRAK|THES)|PPSY(?:VERT[12]|EXP|DIAG|ANW|VERF|MED|THRP|PRAK[12]|THES)",
    inText: true,
    examples: ["PSYALG1", "PSYWISS2", "PSYVWKM", "PSYLABPRAK", "PPSYPRAK1", "PPSYTHRP"],
  },
  {
    // Three printed codes the 2026 amendments gave another module (PSYDIAG with 3 instead of 6 ECTS, PSYEINF, PSYKLIN): the PO
    // 2021 catalogs keep the printed code, the PO 2026 ones write it with their prefix. Not in text: a title printing PSYDIAG
    // names whichever module the student's own catalog has (`catalogModuleInText`).
    department: "psychologie",
    pattern: "PSY(?:DIAG|EINF|KLIN)",
    inText: false,
    examples: ["PSYDIAG", "PSYEINF", "PSYKLIN"],
  },
  {
    // The PO 2026 catalogs' prefixed forms of those three (BPSY-PSYDIAG, PPSY-PSYKLIN): each names one module in every catalog,
    // so a title that prints one finds it only in the catalog that has it, never the other PO's module of the same printed code.
    department: "psychologie",
    pattern: "(?:BPSY|PPSY)-PSY(?:DIAG|EINF|KLIN)",
    inText: true,
    examples: ["BPSY-PSYDIAG", "PPSY-PSYEINF", "PPSY-PSYKLIN"],
  },
  {
    // M.Sc. Psychologie (MPSYMETH, MPSYELC4) and M.Sc. Klinische Psychologie und Psychotherapie (M_KliPP_BQTIII).
    department: "psychologie",
    pattern: "MPSY(?:METH|KOGP|ELC[1-4]|SCI[1-3]|PRAK|DIAG|THES)|M_KliPP_[A-Z]+",
    inText: true,
    examples: ["MPSYMETH", "MPSYELC4", "MPSYSCI3", "MPSYTHES", "M_KliPP_BQTIII", "M_KliPP_S", "M_KliPP_MA"],
  },
  {
    // Informatik's Bachelor modules: the programme's letters and four digits (INFM1110, MEINFM3164, BIOINFM2021, KOINFM3110,
    // KOGM1220) and Kognitionswissenschaft's überfachliche Kompetenzen (KOÜBK3610). Without the two codes the M.Sc.
    // Kognitionswissenschaft PO 2018 gives other modules (`KOGNITIONSWISSENSCHAFT_MASTER_SHAPES`).
    department: "informatik",
    pattern: "(?!KOGM(?:1210|2210))(?:INFM|MEINFM|BIOINFM|KOINFM|KOGM)[0-9]{4}|KOÜBK[0-9]{4}",
    inText: true,
    examples: ["INFM1110", "MEINFM3164", "BIOINFM2021", "KOINFM3110", "KOGM1220", "KOÜBK3610"],
  },
  {
    // Informatik's Master modules: the area's letters, a dash and four digits (INFO-4110, BIO-4120, ML-4103, MEDI-4510,
    // MEDZ-4250), and a lecture's and a seminar's half with -V and -S (INFO-4504-V). A small letter makes another module
    // (INFO-4317a Advanced Computer Architecture is not INFO-4317 Parallele Rechnerarchitekturen). Without the two codes the M.Sc.
    // Kognitionswissenschaft PO 2018 gives other modules.
    department: "informatik",
    pattern: "(?!INFO-4(?:213|367))(?:INFO|BIO|ML|MEDI|MEDZ)-[0-9]{4}(?:[a-z]|-[VS])?",
    inText: true,
    examples: ["INFO-4110", "BIO-4120", "ML-4103", "MEDI-4510", "MEDZ-4250", "INFO-4504-V", "INFO-4317a"],
  },
  ...KOGNITIONSWISSENSCHAFT_MASTER_SHAPES,
  {
    // The few modules the Veranstaltungsverzeichnis prints only without a dash (BIOINF4270, MEDZ4610). The list prints most
    // Bioinformatik modules as "BIOINF4110 (entspricht BIO-4110)" too, and the catalog keeps the ordinance's BIO-4110, so these
    // forms count in a title only among the student's own codes, never hiding a BIO- code later in it.
    department: "informatik",
    pattern: "BIOINF[0-9]{4}|MEDZ[0-9]{4}",
    inText: false,
    examples: ["BIOINF4270", "MEDZ4610"],
  },
  ...LA_INFORMATIK_SHAPES,
  {
    // Institut für Erziehungswissenschaft: the handbooks print bare module numbers (1, 7a, 8.IIb, 14.3, 9b.1), so the catalogs put
    // the programme before them: EWSA- (B.A. Erziehungswissenschaft und Soziale Arbeit/Erwachsenenbildung), SAW- (B.A. Soziale
    // Arbeit und Weiterbildung). No title prints these.
    department: "erziehungswissenschaft",
    pattern: "(?:EWSA|SAW)-[0-9]{1,2}[a-z]?(?:\\.(?:I{1,2}[ab]|[0-9]{1,2}))?",
    inText: false,
    examples: ["EWSA-1", "EWSA-7a", "EWSA-8.IIa", "EWSA-14.10", "SAW-10b", "SAW-9b.1"],
  },
  ...EAS_SHAPES,
  ...ENGLISCH_BIWI_SHAPES,
  {
    // Institut für Politikwissenschaft: the Masters' handbooks print M1 ... M16, with the programme before them: PIR- (M.A. Peace
    // Research and International Relations), MPPSC- (Master of Public Policy and Social Change).
    department: "politikwissenschaft",
    pattern: "(?:PIR|MPPSC)-M[0-9]{1,2}",
    inText: false,
    examples: ["PIR-M1", "PIR-M16", "MPPSC-M8"],
  },
  {
    // Empirische Kulturwissenschaft, M.A.: the core modules M 1 ... M 5 and the Profillinien's MA-MuSa-01, MA-Div-02, MA-Dig-03,
    // with the programme before them (EKW-).
    department: "ekw",
    pattern: "EKW-(?:M [1-5]|MA-(?:MuSa|Div|Dig)-0[1-3])",
    inText: false,
    examples: ["EKW-M 1", "EKW-M 5", "EKW-MA-MuSa-01", "EKW-MA-Div-02", "EKW-MA-Dig-03"],
  },
  ...NF_RECHTSWISSENSCHAFT_SHAPES,
  {
    // Physik: Grundkurse PGK1, PGKAM, Mathematik MP1, Praktika PP1, Vertiefungsfächer VF1–VF9, the Master's FSMA and MKPP.
    department: "physik",
    pattern: "PGK[0-9]|PGK(?:AM|OP)|MP[0-9]|PP[0-9]|VF[0-9]|FSMA|MKPP",
    inText: false,
    examples: ["PGK1", "PGKAM", "MP4", "PP3", "VF7", "FSMA", "MKPP"],
  },
  {
    // Physik's Bachelor modules of Experimental- and Theoretical Physics: BMEPAAP, BMEPPNK, BMTPQM.
    department: "physik",
    // Not searched in text: PO 2013's own modules (PHY-BMEPAAP) print the same letters as PO 2022's.
    pattern: "BM[ET]P[A-Z]{2,4}",
    inText: false,
    examples: ["BMEPAAP", "BMEPPNK", "BMTPQM", "BMTPFQT"],
  },
  {
    // Physik's generic printed codes and PO 2013's own modules with the catalogs' prefix: PHY-OP, PHY-MA, PHY-BMEPAAP. Also
    // the Lehramt's PO 2025 modules (PHY-BLP101), printed BLP101 in the shape of Wirtschaftswissenschaft's codes.
    department: "physik",
    pattern: "PHY-[A-Z][A-Z0-9]{1,8}",
    inText: false,
    examples: ["PHY-OP", "PHY-FINAL", "PHY-MA", "PHY-BMEPAAP", "PHY-PGK3", "PHY-BA"],
  },
  ...ASTRO_PARTICLE_SHAPES,
  ...LA_PHYSIK_SHAPES,
  ...LA_NWT_SHAPES,
  {
    // Chemie: Allgemeine, Anorganische, Organische, Physikalische und Analytische Chemie (AL1, AC4, OC5, PC2, AN3), and the
    // codes with the catalogs' prefix: the generic printed ones (CHE-P, CHE-SK), PO 2014's own modules (CHE-OC1) and its Soft Skills
    // (CHE14-SK), which differ from PO 2025's.
    department: "chemie",
    pattern: "(?:AL|AC|OC|PC|AN)[0-9]|CHE(?:14)?-[A-Z]{1,2}[0-9]?",
    inText: false,
    examples: ["AL1", "AC4", "OC5", "PC2", "AN3", "CHE-P", "CHE-TC", "CHE-BA", "CHE-OC1", "CHE-AL", "CHE14-SK"],
  },
  ...LA_CHEMIE_SHAPES,
  ...CHEMIE_MASTER_SHAPES,
  {
    // Biochemie B.Sc. (BC-1, BC-8a) and M.Sc. Biochemistry PO 2012 (BCM12-6a): numbered modules.
    department: "biochemie",
    pattern: "BC-[0-9]{1,2}[a-z]?|BCM12-[0-9][a-z]?",
    inText: false,
    examples: ["BC-1", "BC-8a", "BC-17", "BCM12-1", "BCM12-6a"],
  },
  {
    // M.Sc. Advanced Biochemistry: BCH-M-ABC, BCH-M-EC-BCH, BCH-M-LABTUE.
    department: "biochemie",
    pattern: "BCH-M-[A-Z][A-Z0-9]{1,5}(?:-[A-Z]{3})?",
    inText: true,
    examples: ["BCH-M-ABC", "BCH-M-EC-BCH", "BCH-M-EC2", "BCH-M-LABTUE", "BCH-M-MSC"],
  },
  {
    // Fachbereich Biologie, B.Sc. PO 2024: "Bio-" and three capitals (Bio-BMZ, Bio-MTP), a Schwerpunktmodul with two digits more
    // (Bio-FBB01, Bio-NEU05). Without the digits, never before a dash and exactly three digits: the handbooks also print a
    // Master's code with "Bio-" before it (Bio-BEE-008, Bio-MIB-207), which is that module, not the B.Sc. module Bio-BEE or Bio-MIB.
    department: "biologie",
    pattern: "Bio-[A-Z]{3}(?:[0-9]{2}|(?!-[0-9]{3}(?![0-9])))",
    inText: true,
    examples: ["Bio-BMZ", "Bio-MTP", "Bio-FBB01", "Bio-NEU05"],
  },
  ...LA_BIOLOGIE_SHAPES,
  {
    // Fachbereich Biologie, the Masters of 2024: the programme's letters, a dash and three digits (CIB-004, MIB-100, BEE-009).
    department: "biologie",
    pattern: "(?:CIB|MIB|BEE)-[0-9]{3}",
    inText: true,
    examples: ["CIB-004", "MIB-100", "BEE-009"],
  },
  {
    // Geographisches Institut, B.Sc. Geographie: "GEO", a space, and two digits or IMP (GEO 21, GEO IMP).
    department: "geographie",
    pattern: "GEO (?:[0-9]{2}|IMP)",
    inText: true,
    examples: ["GEO 11", "GEO 62", "GEO IMP"],
  },
  ...GEOWISSENSCHAFTEN_SHAPES,
  ...ANGLISTIK_2016_SHAPES,
  ...EKW_SHAPES,
  ...EKW_2018_SHAPES,
  ...KUNSTGESCHICHTE_SHAPES,
  ...LA_ISLAM_SHAPES,
  ...LA_KATH_THEOL_SHAPES,
  ...LA_LATEIN_SHAPES,
  ...LA_MATHEMATIK_SHAPES,
  ...MATHEMATIK_SHAPES,
  ...LA_ROMANISTIK_SHAPES,
  ...LA_SPORT_SHAPES,
  ...SPORT_BACHELOR_SHAPES,
  ...MEDIENWISSENSCHAFT_SHAPES,
  ...NANO_SCIENCE_SHAPES,
  ...NEBENFAECHER_WISO_SHAPES,
  ...ERZIEHUNGSWISSENSCHAFT_NF_2018_SHAPES,
  ...KOREANISTIK_SHAPES,
  ...POLITIK_SHAPES,
  ...POLITIK_2019_SHAPES,
  ...POLITIK_2018_SHAPES,
  ...SOZIOLOGIE_SHAPES,
  ...SOZIOLOGIE_2018_SHAPES,
  ...UFG_SHAPES,
];
