/** The sources the Philosophische Fakultät's Master programme rules share, as students cite them. */

/** The examinations office's page with the faculty's current ordinances and module handbooks. */
export const PHIL_ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
/** The university's MRPO 2021, Amtliche Bekanntmachungen Nr. 4/2021, the general part of every department's newer Masters. */
export const MRPO_UNI = {
  doc: "MRPO 2021",
  kind: "ordinance" as const,
  url: "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2021/",
};
/** MRPO § 35 Abs. 2 S. 2 applies § 19 Abs. 3 S. 2 to the Gesamtnote, not S. 3 with the cut: two decimals, cut or rounded unsaid. */
export const MRPO_GRADE = { ...MRPO_UNI, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" };
/** MRPO § 2 Abs. 5: additional CP only as far as the Besonderer Teil allows them. */
export const MRPO_ADDITIONAL = { ...MRPO_UNI, ref: "§ 2 Abs. 5", page: "S. 115" };
/** What the rules say where the Besonderer Teil of an MRPO programme allows no additional CP. */
export const NO_MRPO_ADDITIONAL = {
  maxEcts: 0,
  wording: "Der Besondere Teil sieht keine zusätzlichen CP vor",
  sources: [MRPO_ADDITIONAL],
};
