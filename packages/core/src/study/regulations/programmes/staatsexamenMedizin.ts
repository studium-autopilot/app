/**
 * The rules of the Staatsexamen Medizin and Staatsexamen Zahnmedizin over the whole study, next to their catalogs: the faculty's
 * Studienordnungen for the university's courses, the Approbationsordnungen for the state exams, the practical times and the PJ. What
 * only the Landesprüfungsamt decides, the app says it decides.
 */
import {
  abroadPage,
  aeappro,
  lpaHm,
  lpaZm,
  pjPage,
  stoHm,
  stoHm2022,
  stoPj,
  stoZm,
  zappro,
} from "../generalPartsMedizin";
import type { StudyRules } from "../types";

const application = (portal: string) =>
  `Der Antrag muss bis 10. Januar (Prüfung im Frühjahr) oder 10. Juni (Prüfung im Herbst) beim Landesprüfungsamt eingegangen sein. Über „${portal}“ reicht das Abschicken; Ausdruck und Unterlagen gehen per Post hin. Fehlende Nachweise nimmt das Amt noch bis zu einem eigenen Stichtag an. Ob du zugelassen wirst, entscheidet das Landesprüfungsamt, nicht die App`;

const WITHDRAWAL =
  "Krank oder verhindert: die Gründe unverzüglich dem Landesprüfungsamt mitteilen. Es genehmigt den Rücktritt nur aus wichtigem Grund und kann ein Attest einer bestimmten Ärztin oder eines bestimmten Arztes verlangen. Ohne Genehmigung ist die Prüfung nicht bestanden";

const DISADVANTAGE =
  "Nur wenn du ihn spätestens mit dem Antrag auf Zulassung beim Landesprüfungsamt beantragst; es kann dafür ein ärztliches Attest verlangen";

export const STAATSEXAMEN_MEDIZIN_RULES: readonly StudyRules[] = [
  {
    catalogId: "stex-humanmedizin-po2016",
    po: { name: "StO 2016", from: null, until: null, sources: [stoHm2022("Art. 2", "S. 680")] },
    procedure: "humanmedizin-sto2022",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Mittel aus M1, M2 und M3; die Noten der Fakultät zählen nicht",
      decimals: 2,
      cut: null,
      sources: [aeappro("§ 33 Abs. 1")],
    },
    additional: null,
    further: [
      {
        title: "Zulassung zu den Kursen",
        wording:
          "Die Kurse des 2. Studienjahres setzen Physik, Chemie und Biologie voraus, die Kurse ab dem 9. Fachsemester alle Nachweise und Teilnachweise aus dem 5. und 6. Fachsemester. Die Semester sind eine Empfehlung: Innerhalb der Vorklinik und innerhalb der Klinik lässt sich tauschen",
        sources: [stoHm("§ 26 Abs. 5, § 27 Abs. 10", "S. 349 f."), stoHm2022("Anlagen 3 und 4", "S. 690, 692")],
      },
      {
        title: "Anwesenheit",
        wording: "In jeder Pflichtveranstaltung darfst du höchstens 20 % fehlen",
        sources: [stoHm("§ 8 Abs. 2", "S. 340")],
      },
      {
        title: "Krankenpflegedienst und Erste Hilfe",
        wording:
          "Drei Monate Krankenpflegedienst vor dem Studium oder in der vorlesungsfreien Zeit, teilbar in Abschnitte von je einem Monat. Beides weist du beim Antrag für das M1 nach",
        sources: [aeappro("§§ 5, 6")],
      },
      {
        title: "Antrag für M1, M2 und M3",
        wording: application("Medizin Online"),
        sources: [aeappro("§ 10 Abs. 1, 3 und 4"), lpaHm("Medizin Online")],
      },
      {
        title: "Famulatur",
        wording:
          "Vier Monate in der vorlesungsfreien Zeit zwischen M1 und M2: je einer ambulant, im Krankenhaus und in der hausärztlichen Versorgung, der vierte nach Wahl",
        sources: [aeappro("§ 7 Abs. 3 bis 5")],
      },
      {
        title: "Semester im Ausland",
        wording:
          "Ein bis zwei Semester an einer Partneruniversität sind nach zwei klinischen Semestern möglich, empfohlen ist das 9. Fachsemester. Die Bewerbung in ILIAS ist vom 30. Juni bis 31. Oktober offen, und zwar im Jahr vor dem Studienjahr im Ausland: für 2028/29 also bis 31. Oktober 2027",
        sources: [abroadPage("Bewerbung")],
      },
      {
        title: "Praktisches Jahr",
        wording:
          "48 Wochen nach dem M2, Beginn in der zweiten Hälfte von Mai oder November: je 16 Wochen Innere Medizin, Chirurgie und ein Wahlfach. Die Registrierung im PJ-Portal beginnt etwa sechs bis sieben Monate vorher, also noch vor dem M2; davor steht die betriebsärztliche Vorsorge. Höchstens 30 Fehltage, davon 20 in einem Tertial, dazu bis zu zehn mit Attest. Teilzeit mit 50 oder 75 % ist möglich. Eine Auslandszusage muss sechs Wochen vor dem Tertial im Bereich Studium und Lehre liegen",
        sources: [aeappro("§ 3"), stoPj("§ 2", "S. 107 f."), pjPage("Registrierung, PJ im Ausland")],
      },
      {
        title: "Staatsprüfung nicht bestanden",
        wording:
          "M2, M3 und jeder Teil des M1 lassen sich zweimal wiederholen. Das Landesprüfungsamt lädt selbst zum nächsten Termin, ein neuer Antrag ist nicht nötig. Nach dem M3 kann es vier bis sechs Monate weiteres Praktisches Jahr verlangen",
        sources: [aeappro("§ 20 Abs. 1 und 2, § 21 Abs. 1")],
      },
      { title: "Rücktritt von einer Staatsprüfung", wording: WITHDRAWAL, sources: [aeappro("§§ 18, 19")] },
      {
        title: "Nachteilsausgleich in den Staatsprüfungen",
        wording: DISADVANTAGE,
        sources: [aeappro("§ 11a Abs. 2 und 3")],
      },
    ],
  },
  {
    catalogId: "stex-zahnmedizin-po2022",
    po: { name: "StO 2022", from: "WS 2021/22", until: null, sources: [stoZm("§ 33 Abs. 1 und 2", "S. 663")] },
    procedure: "zahnmedizin-sto2022",
    // Only the first proof and each state exam have a last semester (`furtherDeadlines`, `stateExams`), not the study.
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording: "Keine: Z1, Z2 und Z3 behalten je ihre eigene Note",
      decimals: 2,
      cut: true,
      sources: [zappro("§§ 39, 55, 79")],
    },
    additional: null,
    further: [
      {
        title: "Fristen im Studium",
        wording:
          "Mindestens ein Leistungsnachweis für das Z1 bis zum Ende des 2. Fachsemesters, das Z1 bestanden bis zum Ende des 8., das Z2 bis zum Ende des 12., zum Z3 angemeldet bis zum Ende des 20., sonst erlischt der Prüfungsanspruch. Urlaubssemester zählen nicht. Anders, wenn du die Verspätung nicht zu vertreten hast; darüber entscheidet der Prüfungsausschuss",
        sources: [stoZm("§ 25", "S. 660")],
      },
      {
        title: "Zulassung zu den Kursen",
        wording:
          "Die Kurse für das Z2 beginnen erst nach dem Z1, die klinischen Kurse mit Patientinnen und Patienten erst nach dem Z2 und dem Radiologischen Praktikum; die vier Integrierten Behandlungskurse bauen aufeinander auf. Die Semester sind eine Empfehlung: Innerhalb eines Studienabschnitts lässt sich tauschen",
        sources: [zappro("§ 5 Abs. 3"), stoZm("Anlagen 2 und 3", "S. 671 ff.")],
      },
      {
        title: "Anwesenheit",
        wording: "Mindestens 85 % in den zahnmedizinischen Kursen, 80 % in allen anderen",
        sources: [stoZm("§ 11 Abs. 2", "S. 649")],
      },
      {
        title: "Pflegedienst und Erste Hilfe",
        wording:
          "Ein Monat Pflegedienst vor dem Studium oder in der vorlesungsfreien Zeit. Beides weist du beim Antrag für das Z1 nach; der Nachweis über Erste Hilfe darf dann höchstens drei Jahre alt sein",
        sources: [zappro("§§ 13, 14, § 20 Abs. 1")],
      },
      {
        title: "Antrag für Z1, Z2 und Z3",
        wording: application("Zahnmedizin Online"),
        sources: [zappro("§ 19 Abs. 3, § 20"), lpaZm("Zahnmedizin Online")],
      },
      {
        title: "Famulatur und Strahlenschutz",
        wording:
          "Vier Wochen Famulatur ganztägig in der vorlesungsfreien Zeit nach dem Z1, mindestens zwei Wochen davon in derselben Praxis. Dazu die Sachkunde im Strahlenschutz, die nach dem Radiologischen Praktikum beginnt. Beides weist du beim Antrag für das Z3 nach",
        sources: [zappro("§ 15, § 16 Abs. 2, § 20 Abs. 3")],
      },
      {
        title: "Staatsprüfung nicht bestanden",
        wording:
          "Jeder Teil lässt sich zweimal wiederholen. Das Landesprüfungsamt lädt selbst zum nächsten Termin, ein neuer Antrag ist nicht nötig. Nach dem Z3 kann es bis zu neun Monate weiteres Studium verlangen",
        sources: [zappro("§§ 38, 54, 78")],
      },
      { title: "Rücktritt von einer Staatsprüfung", wording: WITHDRAWAL, sources: [zappro("§§ 26, 27")] },
      {
        title: "Nachteilsausgleich in den Staatsprüfungen",
        wording: DISADVANTAGE,
        sources: [zappro("§ 22 Abs. 2 und 3")],
      },
    ],
  },
];
