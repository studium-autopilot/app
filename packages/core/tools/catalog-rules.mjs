// Rules of the B.Sc. EcoBA (PO 2023) as data for the generated catalog. Each rule names its source; docs/study-model.md lists
// what was checked against the primary texts and what is still open. Module data comes from the notes, not from here.

export const SOURCES = [
  {
    id: "bt",
    title: "Prüfungsordnung B.Sc. Economics and Business Administration, Besonderer Teil (AmtlBek 24/2023)",
    url: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/downloads/",
  },
  {
    id: "brpo",
    title: "Bachelor-Rahmenprüfungsordnung der Wirtschafts- und Sozialwissenschaftlichen Fakultät (BRPO 2021)",
    url: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/downloads/",
  },
  {
    id: "modelPlans",
    title: "Studienverlaufspläne EcoBA (Prüfungsordnungsänderungen 2023)",
    url: "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft/studium/service-beratung/studienorganisation/studienplaene-und-stundenplaene/pruefungsordnungsaenderungen-2023/",
  },
  {
    id: "mhb",
    title: "Modulhandbuch Bachelorstudiengänge Wirtschaftswissenschaft (Stand 24.03.2026)",
    url: "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft/studium/service-beratung/studienorganisation/",
  },
  {
    id: "zio",
    title: "Zulassungs- und Immatrikulationsordnung der Universität Tübingen (Lesefassung 17.12.2025)",
    url: "https://uni-tuebingen.de/studium/bewerbung-und-immatrikulation/allgemeine-informationen-zur-bewerbung/zulassungs-und-immatrikulationsordnung-der-universitaet-tuebingen/",
  },
  {
    id: "faq",
    title: "FAQ Bachelor, Fachbereich Wirtschaftswissenschaft",
    url: "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft/studium/service-beratung/studienfachberatung/faqs-bachelor/",
  },
];

// Official track names as the PO uses them; the app writes its own labels and explanations.
export const TRACKS = [
  { id: "economics", name: "Economics" },
  { id: "ba", name: "Business Administration" },
  { id: "none", name: "ohne Spezialisierung" },
];
// While the student hasn't chosen (before FS 3): ohne Spezialisierung keeps every choice possible.
export const UNDECIDED_TRACK = "none";
// The model plans part by track from the 3rd study semester, so the track is chosen before it starts.
export const TRACK_CHOICE_STUDY_SEMESTER = 3;
// The model plans recommend a semester abroad, usually the 5th (Musterplan, every track); shown, not checked.
export const MILESTONES = [{ kind: "studyAbroad", studySemester: 5 }];

// In the order of the BT. Data Science counts for both disciplines; Elective Studies belongs to neither.
export const FOCUS_AREAS = [
  { id: "economicHistory", name: "Economic History and Development Economics", disciplines: ["economics"] },
  { id: "economicPolicy", name: "Economic Policy", disciplines: ["economics"] },
  { id: "firmsAndMarkets", name: "Firms and Markets", disciplines: ["economics"] },
  { id: "internationalEconomics", name: "International Economics", disciplines: ["economics"] },
  { id: "dataScience", name: "Data Science", disciplines: ["economics", "business"] },
  { id: "bankingAndFinance", name: "Banking and Finance", disciplines: ["business"] },
  { id: "financialAccounting", name: "Financial Accounting and Business Taxation", disciplines: ["business"] },
  { id: "internationalBusiness", name: "International Business", disciplines: ["business"] },
  { id: "managerialAccounting", name: "Managerial Accounting and Organisation", disciplines: ["business"] },
  { id: "marketing", name: "Marketing", disciplines: ["business"] },
  { id: "electiveStudies", name: "Elective Studies", disciplines: [] },
];

export const RULES = {
  totalEcts: 180,
  regularStudySemesters: 6,
  // All exams by the end of this study semester (§ 12 BT). Leave semesters are no study semesters (ZIO § 14 (4)), so this
  // deadline and the orientation deadline move with them.
  maxStudySemesters: 9,
  // ECTS per part and track (§ 2 (2), § 4 (1)–(3) BT).
  ectsByTrack: {
    economics: { compulsory: 84, profile: 0, focus: 75, keySkills: 9, thesis: 12 },
    ba: { compulsory: 84, profile: 12, focus: 63, keySkills: 9, thesis: 12 },
    none: { compulsory: 60, profile: 36, focus: 63, keySkills: 9, thesis: 12 },
  },
  // Orientierungsprüfung: 24 ECTS from these six modules (§ 8 (1) BT) by the end of the 4th study semester (§ 11 BT).
  orientation: {
    modules: ["B110", "S100", "S110", "E101", "S111", "B200"],
    requiredEcts: 24,
    deadlineStudySemester: 4,
  },
  // Key-skills courses (SQ100, 9 ECTS, § 4 BT) count up to that size until SQ100 itself is passed.
  keySkills: { module: "SQ100", maxEcts: 9 },
  // Additional modules (§ 2 (3) BT, BRPO § 2 (5)): up to 30 ECTS, in the transcript, never in the grade.
  additionalMaxEcts: 30,
  grades: {
    // BRPO § 19 (1): the valid single grades (0,7, 4,3, 4,7 and 5,3 are not given).
    steps: [1.0, 1.3, 1.7, 2.0, 2.3, 2.7, 3.0, 3.3, 3.7, 4.0, 5.0],
    passedUpTo: 4.0,
    // § 13 BT: graded focus-area modules (with Elective Studies) and the thesis 66 %, all other graded modules 34 %,
    // each ECTS-weighted (BRPO § 35 (2) with § 19 (3) S. 2).
    focusBlockWeight: 0.66,
    otherBlockWeight: 0.34,
    // The Gesamtnote is cut after two decimals (BRPO § 35 (2) with § 19 (3), see the gap below); the block means are passed on
    // uncut (§ 13 BT).
    decimals: 2,
  },
  // Exactly three areas (§ 4 (5) BT), each 15–30 ECTS including Elective Studies, and the discipline rules per track
  // (MHB pp. 20–28).
  focusAreas: {
    electiveStudies: "electiveStudies",
    areaCount: 3,
    minEcts: 15,
    maxEcts: 30,
    byTrack: {
      economics: { totalEcts: 75, minAreas: { economics: 2, business: 0 } },
      ba: { totalEcts: 63, minAreas: { economics: 0, business: 2 } },
      none: { totalEcts: 63, minAreas: { economics: 1, business: 1 } },
    },
  },
  // Profilbildung: Business Administration takes two of B290, E210, S220 (12 ECTS; FAQ, MHB p. 27); "ohne Spezialisierung"
  // fills an economics and a business part of 18 ECTS each (MHB p. 25). Membership is in the module roles.
  profile: {
    economics: [],
    ba: [{ disciplines: ["economics", "business"], ects: 12 }],
    none: [
      { disciplines: ["economics"], ects: 18 },
      { disciplines: ["business"], ects: 18 },
    ],
  },
};

// What the notes don't say, kept visible instead of guessed.
export const GAPS = [
  {
    id: "s312",
    modules: ["S312"],
    note: "The template notes give S312 no area. Its module description (MHB p. 158) names Data Science and Elective Studies, but the area lists (pp. 29, 31) name only S311 with the same title. Encoded from the description.",
  },
  {
    id: "profileOnce",
    modules: ["B240", "S220"],
    note: "B240 and S220 are in both Profilbildung lists of ohne Spezialisierung; that one module fills only one part follows from the 180 ECTS sum (BT § 2 (2)), not from an explicit rule.",
  },
  {
    id: "gradeTruncation",
    modules: [],
    note: "BRPO § 35 (2) S. 2 cites § 19 (3) S. 2 for the final grade, but since 2021 the cut after two decimals is S. 3. Read as cutting the Gesamtnote; the 66/34 block means stay uncut (BT § 13). Unconfirmed by the Prüfungsamt.",
  },
];
