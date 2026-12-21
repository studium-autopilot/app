/**
 * The B.A. Empirische Kulturwissenschaft's own ordinance of 2018 (the Institut's Lesefassung of the base PO with its amendments,
 * the 5th in AmtlBek 2018 Nr. 7 S. 238-241), which its Hauptfach and Nebenfach keep until the KRPO BTs of 2025 take over
 * (30.09.2028): one Hauptfach of 99 LP with the Bachelorarbeit plus the 21 LP of überfachliche Kompetenzen, one Nebenfach of
 * 60 LP. With EKW as Hauptfach § 2 Abs. 1 lists the Nebenfächer (others on application), each under its own ordinance, so the
 * minor slot takes a Nebenfach of any frame. Read 14.12.2026.
 */
import type { RuleSource } from "../../regulations/types";
import type { Frame } from "./types";

const LESEFASSUNG =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/empirische-kulturwissenschaft/studium/bachelor-hauptfach/studienaufbau-hauptfach-ekw/";
const AMTLBEK_2018 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2018/";
const po = (ref: string, page: string): RuleSource => ({
  doc: "PO B.A. Empirische Kulturwissenschaft 2018 (Lesefassung)",
  ref,
  page,
  kind: "ordinance",
  url: LESEFASSUNG,
});
const a18 = (ref: string, page: string): RuleSource => ({
  doc: "Fünfte Änderung PO B.A. EKW 2018",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2018,
});

export const EKW_2018: Frame = {
  id: "ekw2018",
  name: "PO B.A. Empirische Kulturwissenschaft 2018",
  slots: {
    roles: [
      { role: "major", count: 1 },
      { role: "minor", count: 1, accepts: "any" },
    ],
    // § 2 Abs. 1 lists the Nebenfächer the Hauptfach EKW takes (others on application); `accepts` can't name subjects, so every
    // Nebenfach of any frame is offered and the app doesn't check the list (gap `nebenfachList` in the Hauptfach's catalog).
    sources: [po("§ 1 Abs. 2, § 2 Abs. 1 und 2, § 3 Abs. 5", "S. 4"), po("§ 17 Abs. 1 und 2", "S. 12")],
  },
  // "Die studienbegleitenden Prüfungsleistungen für die Bachelorprüfung im Hauptfach umfassen 89 LP … sowie die Bachelorarbeit";
  // § 25 Abs. 4 weighs the thesis inside the Hauptfach's Fachnote.
  thesis: { roles: ["major"], weight: null, sources: [po("§ 25 Abs. 2 bis 4", "S. 15")] },
  grade: {
    weights: { major: 2, minor: 1 },
    decimals: 1,
    cut: true,
    wording:
      "Fachnote des Hauptfachs zweifach, des Nebenfachs einfach gewichtet; eine Dezimalstelle, alle weiteren gestrichen",
    // § 26 Abs. 1 says nothing of decimals. § 9 Abs. 6 applies Abs. 2 (one decimal, the rest cut) and Abs. 3 to "die Gesamtnoten
    // (§§ 22, 25, 30 u. 38)", a list older than the numbering: § 26 isn't named, § 30 is the Master's admission, there is no § 38.
    // Read as every Gesamtnote, § 26's included (gap `gesamtnoteCut` in the Hauptfach's catalog).
    sources: [po("§ 26 Abs. 1", "S. 15"), po("§ 9 Abs. 6", "S. 8"), a18("Art. 1 (§ 9 Abs. 2)", "S. 238")],
  },
  combination: { sources: [po("§ 2 Abs. 1", "S. 4"), po("§ 3 Abs. 2", "S. 4")] },
};
