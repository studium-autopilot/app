/**
 * The rules of the Staatsexamen Pharmazie over the whole study, next to its catalog: the university's ordinances for the
 * Grundstudium, the Approbationsordnung and the Landesprüfungsamt for what follows, and what only the institute's pages say. Who is
 * admitted to an Abschnitt the Prüfungsausschuss or the Landesprüfungsamt decides, never the app.
 */
import { aappo, coursePage, lpaPh, poPh, procedurePage, stoPh } from "../generalPartsPharmazie";
import type { StudyRules } from "../types";

export const STAATSEXAMEN_PHARMAZIE_RULES: readonly StudyRules[] = [
  {
    catalogId: "stex-pharmazie-po2008",
    po: { name: "PO 2008", from: "SS 2008", until: null, sources: [poPh("§ 1 Abs. 1, § 20")] },
    procedure: "pharmazie-po2008",
    allExamsBy: null,
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: {
      wording:
        "Der Erste Abschnitt zählt zweifach, der Zweite dreifach, der Dritte zweifach, geteilt durch sieben. Im Ersten Abschnitt zählt die Fachnote Chemie und Analytik 1,8-fach, Biologie und Humanbiologie einfach, Technologie, Physik und Mathematik 0,8-fach; welchen Anteil ein Modul an seiner Fachnote hat, steht auf seiner Seite. P2 und P3 sind je das Mittel ihrer Fächer",
      decimals: 2,
      cut: null,
      sources: [aappo("§ 9 Abs. 2 bis 4"), poPh("§ 9 Abs. 3 bis 6, Anlage 2")],
    },
    additional: null,
    further: [
      {
        title: "Platz in den Kursen",
        wording:
          "Deinen Platz in einem Kurs sicherst du dir jedes Semester zu Beginn, indem du da bist; wenn du verhindert bist, schriftlich bis Vorlesungsbeginn. Sonst kann er anders vergeben werden. Ein Kurs muss innerhalb von 12 Monaten nach der Platzvergabe abgeschlossen sein, sonst wiederholst du ihn ganz. Urlaubssemester und Krankheit verlängern die Zeit",
        sources: [stoPh("§ 2 Abs. 5, § 4 Abs. 1")],
      },
      {
        title: "Krank bei einer Prüfung",
        wording:
          "Nimm das Formular des Instituts, für jede Prüfung und jeden Termin ein eigenes. Die drei Werktage sind die Regel; nennt die Kursbesprechung eine andere Frist, gilt die. Nach drei Attesten für dieselbe Prüfung brauchst du ein amtsärztliches. Ob das Attest reicht, entscheidet der Prüfungsausschuss",
        sources: [coursePage("Atteste bei Krankheit")],
      },
      {
        title: "Einsicht",
        wording: "Auf Antrag innerhalb eines Semesters nach Abschluss des Prüfungsverfahrens",
        sources: [poPh("§ 18")],
      },
      {
        title: "Alternatives oder zentrales Verfahren",
        wording:
          "Im Ersten Abschnitt zählen deine Modulprüfungen. So rechnet auch die App. Wer stattdessen die vier zentralen Klausuren des Landes schreiben will, muss das bis zum Ende des 2. Fachsemesters schriftlich beim Prüfungsausschuss beantragen und ist dann daran gebunden. Dann gilt auch ein früherer Tag als der, den die App für P1 zeigt: Der Antrag muss bis 10. Januar oder 10. Juni beim Landesprüfungsamt sein",
        sources: [poPh("§ 1 Abs. 2"), aappo("§ 6 Abs. 2")],
      },
      {
        title: "Famulatur",
        wording:
          "Acht Wochen ganztägig in der vorlesungsfreien Zeit, am Stück oder zweimal vier Wochen ohne Unterbrechung. Mindestens vier davon in einer öffentlichen Apotheke in Deutschland, die keine Zweigapotheke ist. Sie muss vor dem Antrag für P1 fertig sein: Wer ihn im Juli des 4. Semesters stellt, hat dafür nur die Zeit bis zu den Ferien nach dem 3. Semester. Mit einer Ausbildung als PTA oder Pharmazieingenieur*in entfällt sie; trag sie dann als anerkannt ein",
        sources: [aappo("§ 3"), lpaPh("Merkblatt Famulatur")],
      },
      {
        title: "Antrag für P1",
        wording:
          "Noch im 4. Semester, bis 15. Juli (wer im Wintersemester so weit ist: bis 31. Januar), beim Prüfungsamt Pharmazie, über dessen Kurs in Moodle. Fehlende Unterlagen bis 31. März oder 30. September; das ist eine Ausschlussfrist. Über die Zulassung entscheidet der Prüfungsausschuss",
        sources: [procedurePage("Deadline"), poPh("§ 13")],
      },
      {
        title: "Vom Grund- ins Hauptstudium",
        wording:
          "Nachweise für P2 kannst du vor dem bestandenen Ersten Abschnitt nur in dem einen Semester erwerben, das auf deine erste Zulassung zu P1 folgt",
        sources: [stoPh("§ 2 Abs. 3"), aappo("§ 15 Abs. 5")],
      },
      {
        title: "Hauptvorlesungen",
        wording:
          "Die vier Hauptvorlesungen laufen vom 5. bis zum 8. Semester und bereiten auf P2 vor, die Vorlesung Spezielle Rechtsgebiete im Wintersemester auf P3. Dafür gibt es keinen Nachweis, darum fehlen sie in der Zählung. Im Stundenplan stehen sie, sobald du sie in Alma belegst",
        sources: [coursePage("Hauptstudium"), stoPh("Anlage 2")],
      },
      {
        title: "Antrag für P2",
        wording:
          "Bis 20. Januar oder 20. Juni beim Landesprüfungsamt, über „Pharmazie Online“. Das Institut schickt deine Leistungsübersicht selbst dorthin; was noch fehlt, nimmt das Amt bis zu einem eigenen Stichtag an. Bestehst du danach eine Klausur nicht, nimm den Antrag sofort schriftlich zurück. P2 sind fünf mündliche Prüfungen, meist in der vorlesungsfreien Zeit; die Tage kennt das Studiendekanat. Über die Zulassung entscheidet das Landesprüfungsamt",
        sources: [aappo("§ 6 Abs. 2, §§ 12, 18"), lpaPh("Hinweise zum Zweiten Abschnitt")],
      },
      {
        title: "Praktisches Jahr",
        wording:
          "Zwölf Monate nach P2, in der App das 9. und 10. Semester: sechs in einer öffentlichen Apotheke in Deutschland, sechs nach Wahl, etwa im Krankenhaus, in der Industrie oder im Ausland. Teilzeit ist möglich. Urlaub zählt mit, so viel der Bundesrahmentarifvertrag vorsieht, höchstens 20 Tage je Hälfte, dazu insgesamt zehn Tage mit Attest oder aus einem anderen wichtigen Grund; sind es mehr, holst du alle Fehltage dieser Hälfte nach. Zum begleitenden Unterricht im Frühjahr und im Herbst meldest du dich selbst bei der Landesapothekerkammer an",
        sources: [aappo("§ 4"), lpaPh("Merkblatt praktische Ausbildung")],
      },
      {
        title: "Antrag für P3",
        wording:
          "Bis 1. März oder 1. September beim Landesprüfungsamt, über „Pharmazie Online“. Danach lässt sich der Termin nicht mehr ändern. Läuft die Ausbildung noch, reicht erst eine vorläufige Bescheinigung; die endgültige muss spätestens zu Beginn der Prüfung vorliegen",
        sources: [lpaPh("Merkblatt zum Dritten Abschnitt")],
      },
      {
        title: "Nicht bestanden",
        wording:
          "In P2 und P3 lässt sich jedes Fach zweimal wiederholen, meist innerhalb von drei Monaten. Das Landesprüfungsamt lädt dich dazu selbst. Ist auch die zweite Wiederholung nicht bestanden, ist die Pharmazeutische Prüfung insgesamt endgültig nicht bestanden. Ist eine Prüfung des Ersten Abschnitts endgültig nicht bestanden, ist ein Weiterstudium der Pharmazie in Tübingen nicht mehr möglich",
        sources: [aappo("§ 12 Abs. 2, § 15 Abs. 3 und 4"), poPh("§ 15 Abs. 5")],
      },
      {
        title: "Rücktritt von P2 oder P3",
        wording:
          "Nur mit Genehmigung des Landesprüfungsamts und aus wichtigem Grund: sofort mitteilen. Bist du krank, lass dich am Prüfungstag untersuchen und schick das Attest innerhalb von drei Tagen, für jeden Prüfungstag ein eigenes. Ohne Genehmigung ist die Prüfung nicht bestanden",
        sources: [aappo("§ 13"), lpaPh("Hinweise zum Rücktritt, Stand 01.10.2022")],
      },
    ],
  },
];
