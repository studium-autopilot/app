/**
 * The exam rules of the general parts the department's programmes follow: BRPO 2021 (B.Sc.), KRPO 2021 (Nebenfach), MRPO 2021
 * (M.Sc.), and the Lehramt's B.Ed. (2015) and M.Ed. (2018) general parts. Each with its paragraph and the page of the Amtliche
 * Bekanntmachungen it stands on (read 11.11.2026). The three working days for a certificate are the Studienfachberatung's FAQs
 * (Bachelor and Master), never the ordinance's. The three Rahmenordnungen are the university's, for every department's programmes:
 * another department's take them as `-uni`, without Wirtschaftswissenschaft's FAQ, or with its own department's certificate
 * deadline (`-psychologie`, `-informatik`, `-biologie`). Unconfirmed: the B.Ed.'s twelve working days stand in its general part, but
 * whether they apply to a Wirtschaftswissenschaft exam imported from a B.Sc. (§ 25 Abs. 6) the texts don't settle. Programmes of
 * other departments that keep a general part of their own from before 2021 have it here too, or in a file of its own listed here,
 * with its own name (a Fachbereich's, such as Asien- und Orientwissenschaften', under that Fachbereich's name).
 */
import type { ExamProcedure } from "./types";
import {
  AMTLBEK_2021,
  BIO_CERTIFICATE,
  EW_BA_2012,
  FAQ,
  FAQ_MASTER,
  INFO_CERTIFICATE,
  MRPO_PAGES,
  PSY_CERTIFICATE,
  advancedBiochemistryMaster,
  clBa,
  clBa2016,
  lehramt,
  mewMa,
  neuphilMa,
  physikMaster,
  rahmenordnung,
} from "./generalPartBuilders";
import { ALTERTUM_GENERAL_PARTS } from "./generalPartsAltertum";
import { AOW_BA_2012 } from "./generalPartsAow";
import { EKW_BA_2018 } from "./generalPartsEkw";
import { EW_NF_GENERAL_PARTS } from "./generalPartsEwNf";
import { EVTHEOL_DIPLOM_2019, EVTHEOL_PO_I } from "./generalPartsEvtheol";
import { GESCHICHTE_GENERAL_PARTS } from "./generalPartsGeschichte";
import { JURA_NF_2020, JURA_STUDPRO_2019 } from "./generalPartsJura";
import { MATHNAT_GENERAL_PARTS } from "./generalPartsMathNat";
import { HUMANMEDIZIN_2022, ZAHNMEDIZIN_2022 } from "./generalPartsMedizin";
import { PFLEGE_GENERAL_PARTS, btMt2020, btMt2024, btMt2025, medizintechnik } from "./generalPartsMedizintechnikPflege";
import { MEW_BA_GENERAL_PARTS } from "./generalPartsMedienwissenschaft";
import { NEUPHILOLOGIE_GENERAL_PARTS } from "./generalPartsNeuphilologie";
import { POL_GENERAL_PARTS } from "./generalPartsPol";
import { RHETORIK_GENERAL_PARTS, withRhetorikRetakes } from "./generalPartsRhetorik";
import { SOZ_BA_2018 } from "./generalPartsSoziologie";
import { UFG_GENERAL_PARTS } from "./generalPartsUfg";
import { AT_BED, AT_MED, atBed, atMed } from "./lehramtSources";

const BRPO_PAGES = {
  withdrawal: "S. 79 f.",
  illness: "S. 80",
  noShow: "S. 80",
  retake: "S. 82",
  passing: "S. 79",
  inspection: "S. 81",
  reconsideration: "S. 79",
  disadvantage: "S. 78",
};
const KRPO_PAGES = {
  withdrawal: "S. 102",
  illness: "S. 102",
  noShow: "S. 102 f.",
  retake: "S. 104",
  passing: "S. 101 f.",
  inspection: "S. 104",
  reconsideration: "S. 101 f.",
  disadvantage: "S. 100",
};

export const GENERAL_PARTS: readonly ExamProcedure[] = [
  rahmenordnung("brpo2021", "BRPO 2021", BRPO_PAGES, { workingDays: 3, sources: [FAQ] }),
  rahmenordnung("krpo2021", "KRPO 2021", KRPO_PAGES, { workingDays: 3, sources: [FAQ] }),
  // The Master FAQ's "nur während der Anmeldephase abmelden" is outdated (it still gives the old address). § 22 Abs. 1 gives the
  // working day before a written exam and the sixth before an oral one, Saturdays not counted; the Prüfungsamt's Fristen page for
  // the whole Fachbereich also ends a written exam's withdrawal the day before, though it says "einen Tag", not "Werktag" (read
  // 05.12.2026). Shown to students (Philip, 05.12.).
  rahmenordnung("mrpo2021", "MRPO 2021", MRPO_PAGES, { workingDays: 3, sources: [FAQ_MASTER] }),
  // The same ordinances for another department's programmes, without a FAQ's certificate deadline (a department whose own FAQ
  // names one gets an entry of its own with that source).
  rahmenordnung("brpo2021-uni", "BRPO 2021", BRPO_PAGES, null, AMTLBEK_2021),
  rahmenordnung("krpo2021-uni", "KRPO 2021", KRPO_PAGES, null, AMTLBEK_2021),
  withRhetorikRetakes(rahmenordnung("krpo2021-rhetorik", "KRPO 2021", KRPO_PAGES, null, AMTLBEK_2021)),
  rahmenordnung("mrpo2021-uni", "MRPO 2021", MRPO_PAGES, null, AMTLBEK_2021),
  rahmenordnung("brpo2021-psychologie", "BRPO 2021", BRPO_PAGES, PSY_CERTIFICATE, AMTLBEK_2021),
  rahmenordnung("mrpo2021-psychologie", "MRPO 2021", MRPO_PAGES, PSY_CERTIFICATE, AMTLBEK_2021),
  rahmenordnung("brpo2021-informatik", "BRPO 2021", BRPO_PAGES, INFO_CERTIFICATE, AMTLBEK_2021),
  rahmenordnung("mrpo2021-informatik", "MRPO 2021", MRPO_PAGES, INFO_CERTIFICATE, AMTLBEK_2021),
  rahmenordnung("brpo2021-biologie", "BRPO 2021", BRPO_PAGES, BIO_CERTIFICATE, AMTLBEK_2021),
  rahmenordnung("mrpo2021-biologie", "MRPO 2021", MRPO_PAGES, BIO_CERTIFICATE, AMTLBEK_2021),
  medizintechnik(
    rahmenordnung("brpo2021-medizintechnik-2025", "BRPO 2021", BRPO_PAGES, null, AMTLBEK_2021),
    btMt2025("§ 7", "S. 232"),
    btMt2025("§ 9", "S. 235"),
  ),
  medizintechnik(
    rahmenordnung("brpo2021-medizintechnik-2024", "BRPO 2021", BRPO_PAGES, null, AMTLBEK_2021),
    btMt2024("§ 7", "S. 478"),
    btMt2024("§ 9", "S. 478"),
  ),
  medizintechnik(
    rahmenordnung("brpo2021-medizintechnik-2020", "BRPO 2021", BRPO_PAGES, null, AMTLBEK_2021),
    btMt2020("§ 12", "S. 197"),
    btMt2020("§ 13", "S. 197"),
  ),
  // Their pages with every Lehramt subject's citations of the same general parts (`lehramtSources.ts`).
  lehramt("bed2015", AT_BED.doc, 12, true, atBed),
  lehramt("bed2015-biologie", AT_BED.doc, 12, true, atBed, BIO_CERTIFICATE),
  lehramt("med2018", AT_MED.doc, 1, false, atMed),
  lehramt("med2018-biologie", AT_MED.doc, 1, false, atMed, BIO_CERTIFICATE),
  physikMaster(),
  advancedBiochemistryMaster(),
  // Programmes with an Allgemeiner Teil of their own.
  EW_BA_2012,
  AOW_BA_2012,
  EKW_BA_2018,
  JURA_NF_2020,
  JURA_STUDPRO_2019,
  HUMANMEDIZIN_2022,
  ZAHNMEDIZIN_2022,
  EVTHEOL_PO_I,
  EVTHEOL_DIPLOM_2019,
  ...PFLEGE_GENERAL_PARTS,
  SOZ_BA_2018,
  ...MATHNAT_GENERAL_PARTS,
  ...ALTERTUM_GENERAL_PARTS,
  ...EW_NF_GENERAL_PARTS,
  ...GESCHICHTE_GENERAL_PARTS,
  ...MEW_BA_GENERAL_PARTS,
  ...NEUPHILOLOGIE_GENERAL_PARTS,
  ...POL_GENERAL_PARTS,
  ...RHETORIK_GENERAL_PARTS,
  ...UFG_GENERAL_PARTS,
  // Computerlinguistik's own general parts, from before the Rahmenordnungen: ten working days' withdrawal in the B.A., each retake
  // by the semester after next counted from the first failure, no Überdenkung, no grace weeks, no deadline for a Nachteilsausgleich.
  {
    id: "at-cl-ba-2014",
    name: "AT B.A. Computerlinguistik 2014",
    withdrawal: {
      writtenWorkingDays: 10,
      oralWorkingDays: 10,
      saturdayCounts: false,
      sources: [clBa("§ 33 Abs. 1 S. 3 und 4", "S. 491 f.")],
    },
    illness: { sources: [clBa("§ 33 Abs. 2", "S. 492")], certificate: null },
    noShow: { sources: [clBa("§ 33 Abs. 1 und 3", "S. 491 f.")] },
    retake: {
      maxAttempts: 2,
      withinSemesters: [2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [clBa("§ 27 Abs. 1 und 6", "S. 489"), clBa2016("Art. 1 Nr. 10 (§ 27 Abs. 2 S. 1)", "S. 668")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [clBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 486, 488, 490")],
    },
    inspection: { withinWeeks: 4, sources: [clBa("§ 36 Abs. 2", "S. 493")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [clBa("§ 18 Abs. 4", "S. 483")] },
  },
  {
    id: "at-neuphil-ma-2017",
    name: "AT M.A. Neuphilologie 2017",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [neuphilMa("§ 25 Abs. 1 S. 3 und 4", "S. 212")],
    },
    illness: { sources: [neuphilMa("§ 25 Abs. 2", "S. 212")], certificate: null },
    noShow: { sources: [neuphilMa("§ 25 Abs. 1 und 3", "S. 211 f.")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [neuphilMa("§ 19 Abs. 1, 2 und 6", "S. 209")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [neuphilMa("§ 14 Abs. 3 S. 2, § 18 Abs. 1, § 21 Abs. 2", "S. 206, 208, 210")],
    },
    inspection: { withinWeeks: 4, sources: [neuphilMa("§ 28 Abs. 2", "S. 214")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [neuphilMa("§ 10 Abs. 4", "S. 203")] },
  },
  // The M.A. Medienwissenschaft's own general part of 2019, for its PO 2019 (the PO 2026 follows the MRPO): each retake by the
  // semester after next counted from the first failure, no Überdenkung, no grace weeks, no deadline for a Nachteilsausgleich.
  {
    id: "at-mew-ma-2019",
    name: "AT M.A. Medienwissenschaft 2019",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [mewMa("§ 25 Abs. 1 S. 3 und 4", "S. 46")],
    },
    illness: { sources: [mewMa("§ 25 Abs. 2", "S. 46")], certificate: null },
    noShow: { sources: [mewMa("§ 25 Abs. 1 und 3", "S. 46")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [mewMa("§ 19 Abs. 1, 2 und 6", "S. 43 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [mewMa("§ 14 Abs. 3 S. 2, § 18 Abs. 1, § 21 Abs. 2", "S. 40, 43, 45")],
    },
    inspection: { withinWeeks: 4, sources: [mewMa("§ 28 Abs. 2", "S. 48")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [mewMa("§ 10 Abs. 4", "S. 38")] },
  },
];
