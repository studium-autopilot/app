/**
 * The two first-semester courses of the demo student (third semester): S100, the second attempt after a failed exam, and
 * B180, moved from the first semester. Lecturers appear only as chairs; every title and number is invented.
 */
import type { DemoDay } from "../dates";
import { exerciseSheet, sheet, slides, type DocumentRevision } from "../documents/files";
import { permalinkUrl } from "./markup";
import { weekPlan, weeklySessions } from "./sessions";
import type { CourseNode, FileNode, FolderNode } from "./tree";

const S100_HEADER = "S100 Mathematische Methoden der Wirtschaftswissenschaft";
const B180_HEADER = "B180 Jahresabschluss";

const S100_TOPICS = [
  "Vektoren und Matrizen", "Lineare Gleichungssysteme", "Determinanten und Inverse", "Eigenschaften univariater Funktionen",
  "Ableitungen und Elastizitäten", "Optimierung univariater Funktionen", "Multivariate Funktionen", "Komparative Statik",
  "Optimierung multivariater Funktionen", "Optimierung unter Nebenbedingungen", "Lagrange-Methode in der Ökonomik",
  "Integralrechnung", "Integralrechnung: Konsumenten- und Produzentenrente", "Wiederholung und Klausurvorbereitung",
];

const s100Sheet = (number: number, topic: string, tasks: readonly (readonly string[])[]) =>
  exerciseSheet(S100_HEADER, `Übungsblatt ${number} – ${topic}`, tasks);

function file(ref: number, title: string, demo: FileNode["file"], days: number, minute: number, version?: number): FileNode {
  return { kind: "file", ref, title, file: demo, modified: { days, minute }, ...(version ? { version } : {}) };
}

/**
 * S100. Revision 2 also edits the course page (a room change) and adds a web link, so the demo's first refresh shows them under
 * "Neu und geändert" next to B180's new version. `wholeSemester`: a session for every lecture week (the real-size demo).
 */
export function s100Course(day: DemoDay, semester: string, revision: DocumentRevision, wholeSemester = false): CourseNode {
  const sessions = weeklySessions(day, {
    wholeSemester, course: 1, weekday: 1, startMinute: 615, endMinute: 705, label: "Sitzung", topics: S100_TOPICS, header: S100_HEADER,
    outline: (topic) => [
      { heading: "Lernziele", lines: [`Begriffe und Sätze zu „${topic}“ anwenden`, "Rechenwege an ökonomischen Beispielen nachvollziehen", "Typische Klausuraufgaben erkennen"] },
      { heading: "Beispiel", lines: ["Gewinnfunktion G(x) = –2x² + 40x – 50", "G'(x) = –4x + 40 = 0, also x* = 10", "G''(x) = –4 < 0: Maximum, G(10) = 150"] },
    ],
  });
  return {
    kind: "course",
    ref: 5310100,
    title: `S100 Mathematische Methoden der Wirtschaftswissenschaft - ${semester}`,
    moduleCode: "S100",
    description: "Vorlesung Mo 10–12 Uhr, Übung Mi 14–16 Uhr",
    intro: revision === 2
      ? "Willkommen! Folien, Übungsblätter und Altklausuren finden Sie hier. Fragen bitte ins Forum. Die Vorlesung ist ab sofort im Hörsaal 21."
      : "Willkommen! Folien, Übungsblätter und Altklausuren finden Sie hier. Fragen bitte ins Forum.",
    weekPlan: weekPlan(day, S100_TOPICS, { sheets: permalinkUrl("fold", 5310121), recording: (week) => `https://timms.example.org/tp/s100-${week}` }),
    blocks: [
      {
        title: "Vorlesung", itemGroup: 5310110, rows: "_other",
        items: [
          { kind: "folder", type: "fold", ref: 5310111, title: "Vorlesungsfolien", description: "Folien zu jedem Kapitel", children: [
            file(5310112, "Folien Kapitel 1 – Lineare Algebra", slides(S100_HEADER, [
              { heading: "Kapitel 1: Lineare Algebra", lines: [] },
              { heading: "Matrizen", lines: ["Eine m×n-Matrix hat m Zeilen und n Spalten", "Matrizen gleicher Größe werden elementweise addiert", "Produkt AB: Spaltenzahl von A = Zeilenzahl von B"] },
              { heading: "Lineare Gleichungssysteme", lines: ["Ax = b mit quadratischem A", "Eindeutig lösbar genau dann, wenn det(A) ungleich 0", "Lösung mit dem Gauß-Verfahren"] },
            ]), -27, 545),
            file(5310113, "Folien Kapitel 2 – Eigenschaften univariater Funktionen", slides(S100_HEADER, [
              { heading: "Kapitel 2: Eigenschaften univariater Funktionen", lines: [] },
              { heading: "Monotonie und Krümmung", lines: ["f' > 0: streng monoton steigend", "f'' < 0: streng konkav", "Wendepunkt: f'' wechselt das Vorzeichen"] },
              { heading: "Elastizität", lines: ["Elastizität: f'(x) · x / f(x)", "Betrag > 1: elastisch, Betrag < 1: unelastisch"] },
            ]), -13, 560),
            file(5310114, "Folien Kapitel 3 – Optimierung univariater Funktionen", slides(S100_HEADER, [
              { heading: "Kapitel 3: Optimierung univariater Funktionen", lines: [] },
              { heading: "Notwendige Bedingung", lines: ["Ist x* ein inneres lokales Extremum, so gilt f'(x*) = 0"] },
              { heading: "Hinreichende Bedingung", lines: ["f'(x*) = 0 und f''(x*) < 0: lokales Maximum", "f'(x*) = 0 und f''(x*) > 0: lokales Minimum"] },
              { heading: "Anwendung: Gewinnmaximierung", lines: ["Grenzerlös = Grenzkosten", "Prüfen Sie die Randpunkte des Definitionsbereichs"] },
            ]), -1, 707),
          ] },
          file(5310115, "Formelsammlung", sheet(S100_HEADER, [
            { heading: "Formelsammlung – Ableitungen", lines: ["(x^n)' = n · x^(n–1)", "(e^x)' = e^x", "(ln x)' = 1/x", "Kettenregel: (f(g(x)))' = f'(g(x)) · g'(x)"] },
            { heading: "Formelsammlung – Optimierung", lines: ["Lagrange-Funktion: L = f(x, y) – Lambda · (g(x, y) – c)", "Bedingungen: dL/dx = 0, dL/dy = 0, g(x, y) = c"] },
          ]), -30, 480),
        ],
      },
      { title: "Sitzungen", rows: "sess", items: sessions },
      {
        title: "Übung", itemGroup: 5310120, rows: "_other",
        items: [
          { kind: "folder", type: "fold", ref: 5310121, title: "Übungsblätter", children: [
            { kind: "folder", type: "fold", ref: 5310122, title: "Lösungen", children: [
              file(5310123, "Lösung Übungsblatt 1", sheet(S100_HEADER, [{ heading: "Lösung Übungsblatt 1", lines: ["Aufgabe 1: AB = ((7, 10), (15, 22))", "Aufgabe 2: x = 2, y = –1"] }]), -20, 600),
              file(5310124, "Lösung Übungsblatt 2", sheet(S100_HEADER, [{ heading: "Lösung Übungsblatt 2", lines: ["Aufgabe 1: det(A) = –2, A ist invertierbar", "Aufgabe 2: Rang 2"] }]), -13, 600),
              file(5310125, "Lösung Übungsblatt 3", sheet(S100_HEADER, [{ heading: "Lösung Übungsblatt 3", lines: ["Aufgabe 1: Elastizität –0,5 bei p = 4 (unelastisch)", "Aufgabe 2: f ist für x > 0 streng konkav"] }]), -6, 600),
            ] },
            file(5310126, "Übungsblatt 1", s100Sheet(1, "Matrizen", [["Berechnen Sie AB für A = ((1, 2), (3, 4)) und B = A."], ["Lösen Sie 2x + y = 3, x – y = 3."]]), -28, 840),
            file(5310127, "Übungsblatt 2", s100Sheet(2, "Determinanten", [["Berechnen Sie det(A) für A = ((1, 2), (3, 4))."], ["Bestimmen Sie den Rang von ((1, 2), (2, 4))."]]), -21, 840),
            file(5310128, "Übungsblatt 3", s100Sheet(3, "Elastizitäten", [["Berechnen Sie die Preiselastizität von x(p) = 12 – p bei p = 4."], ["Zeigen Sie, dass f(x) = ln x streng konkav ist."]]), -14, 840),
            file(5310129, "Übungsblatt 4", s100Sheet(4, "Optimierung", [["Maximieren Sie G(x) = –2x² + 40x – 50."], ["Ein Monopolist hat p(x) = 100 – 2x und K(x) = 20x. Bestimmen Sie x*."], ["Abgabe als PDF in ILIAS bis zur angegebenen Frist."]]), -5, 845),
          ] },
          { kind: "object", type: "exc", ref: 5310130, title: "Abgabe Übungsblatt 4", description: "Abgabe einzeln oder zu zweit", due: { days: 2, minute: 720 } },
          { kind: "folder", type: "fold", ref: 5310160, title: "Tutorien", description: "Bitte nur einer Gruppe beitreten", children: [
            { kind: "folder", type: "grp", ref: 5310161, title: "Tutorium Gruppe 1", description: "Dienstag, 16:15 - 17:45 Uhr, Alte Physik, Raum 0.12", member: false, children: [] },
            s100Tutorial(),
            { kind: "folder", type: "grp", ref: 5310163, title: "Tutorium Gruppe 3", description: "Freitag, 08:15 - 09:45 Uhr, Kupferbau, Raum 21", member: false, children: [] },
          ] },
        ],
      },
      {
        title: "Inhalt", rows: "_other",
        items: [
          { kind: "folder", type: "fold", ref: 5310140, title: "Altklausuren", description: "Zur Klausurvorbereitung", children: [
            file(5310141, "Altklausur WS 2024/25", sheet(S100_HEADER, [
              { heading: "Klausur WS 2024/25 – Aufgabe 1 (20 Punkte)", lines: ["Lösen Sie das Gleichungssystem mit dem Gauß-Verfahren."] },
              { heading: "Aufgabe 2 (25 Punkte)", lines: ["Maximieren Sie U(x, y) = x·y unter 2x + 4y = 40."] },
              { heading: "Aufgabe 3 (15 Punkte)", lines: ["Berechnen Sie die Konsumentenrente für p(x) = 10 – x bei p = 4."] },
            ]), -40, 610),
            file(5310142, "Altklausur WS 2024/25 – Lösungsskizze", sheet(S100_HEADER, [
              { heading: "Lösungsskizze WS 2024/25", lines: ["Aufgabe 2: x* = 10, y* = 5, Lambda = 2,5", "Aufgabe 3: KR = 18"] },
            ]), -40, 615),
          ] },
          { kind: "object", type: "frm", ref: 5310150, title: "Fragen zur Vorlesung" },
          ...(revision === 2
            ? [{ kind: "object" as const, type: "webr" as const, ref: 5310151, title: "Probe-Zwischentest", description: "Zum Üben vor dem Zwischentest" }]
            : []),
        ],
      },
    ],
  };
}

/** The exercise group the student belongs to; it also appears in "Meine Kurse und Gruppen". */
export function s100Tutorial(): FolderNode {
  return {
    kind: "folder", type: "grp", ref: 5310162, title: "Tutorium Gruppe 2",
    description: "Mittwoch, 14:15 - 15:45 Uhr, Seminarraum E 02", member: true,
    children: [
      file(5310164, "Tutorium Gruppe 2 – Folien Woche 4", slides(S100_HEADER, [
        { heading: "Tutorium Gruppe 2 – Woche 4", lines: [] },
        { heading: "Wiederholung", lines: ["Notwendige und hinreichende Bedingung", "Randlösungen nicht vergessen"] },
      ]), -4, 1010),
      file(5310165, "Zusatzaufgaben Optimierung", exerciseSheet(S100_HEADER, "Zusatzaufgaben", [["Bestimmen Sie die Extrema von f(x) = x³ – 3x."], ["Wo ist f(x) = x · e^(–x) maximal?"]]), -4, 1015),
    ],
  };
}

function b180Chapter3(revision: DocumentRevision) {
  const second = revision === 2;
  return slides(B180_HEADER, [
    { heading: "Kapitel III: Der Jahresabschluss", lines: [] },
    { heading: "Bestandteile", lines: second
      ? ["Bilanz und Gewinn- und Verlustrechnung (§ 242 HGB)", "Kapitalgesellschaften zusätzlich: Anhang (§ 264 HGB)", "Lagebericht für mittelgroße und große Kapitalgesellschaften"]
      : ["Bilanz und Gewinn- und Verlustrechnung", "Kapitalgesellschaften: Anhang"] },
    { heading: "Grundsätze ordnungsmäßiger Buchführung", lines: second
      ? ["Vorsichtsprinzip und Imparitätsprinzip", "Realisationsprinzip: Gewinne erst bei Umsatz", "Beispiel: drohender Verlust aus einem Liefervertrag"]
      : ["Vorsichtsprinzip", "Realisationsprinzip"] },
    { heading: "Fristen", lines: ["Aufstellung innerhalb von drei Monaten nach dem Stichtag", "Offenlegung im Unternehmensregister"] },
  ]);
}

export function b180Course(_day: DemoDay, semester: string, revision: DocumentRevision): CourseNode {
  return {
    kind: "course",
    ref: 5310200,
    title: `B180 Jahresabschluss - ${semester}`,
    moduleCode: "B180",
    description: "Vorlesung Di 8–10 Uhr, Übung Do 10–12 Uhr",
    intro: "Die Vorlesungsaufzeichnungen erscheinen jeweils am Folgetag.",
    blocks: [{
      title: "Inhalt", rows: "_other",
      items: [
        { kind: "folder", type: "fold", ref: 5310210, title: "Vorlesungsfolien", children: [
          file(5310211, "Folien Kapitel I – Gegenstand und Zweck des Rechnungswesens", slides(B180_HEADER, [
            { heading: "Kapitel I: Gegenstand und Zweck des betrieblichen Rechnungswesens", lines: [] },
            { heading: "Adressaten", lines: ["Intern: Management, Controlling", "Extern: Eigentümer, Gläubiger, Fiskus"] },
          ]), -29, 470),
          file(5310212, "Folien Kapitel II – Finanzbuchhaltung", slides(B180_HEADER, [
            { heading: "Kapitel II: Finanzbuchhaltung", lines: [] },
            { heading: "Doppelte Buchführung", lines: ["Jeder Geschäftsvorfall berührt mindestens zwei Konten", "Buchungssatz: Soll an Haben"] },
            { heading: "Beispiel", lines: ["Kauf von Waren auf Ziel, 1.000 €", "Waren 1.000 € an Verbindlichkeiten aus L. u. L. 1.000 €"] },
          ]), -15, 475),
          file(5310213, "Folien Kapitel III – Der Jahresabschluss", b180Chapter3(revision),
            revision === 2 ? -1 : -8, revision === 2 ? 1060 : 545, revision === 2 ? 2 : undefined),
        ] },
        { kind: "folder", type: "fold", ref: 5310220, title: "Übungen", children: [
          file(5310221, "Übungsblatt 3 – Buchungssätze", exerciseSheet(B180_HEADER, "Übungsblatt 3", [
            ["Bilden Sie die Buchungssätze: Barverkauf von Waren für 500 €."], ["Tilgung eines Darlehens über 2.000 € per Bank."],
          ]), -7, 600),
          file(5310222, "Kontenrahmen (Auszug)", sheet(B180_HEADER, [{ heading: "Kontenrahmen (Auszug)", lines: ["0 Anlagevermögen", "1 Umlaufvermögen", "2 Eigenkapital", "3 Fremdkapital"] }]), -29, 480),
        ] },
        { kind: "object", type: "exc", ref: 5310230, title: "Hausaufgabe 2: Buchungssätze", due: { days: 5, minute: 1435 } },
        { kind: "object", type: "webr", ref: 5310240, title: "Vorlesungsaufzeichnungen", description: "Nur im Uni-Netz abrufbar." },
      ],
    }],
  };
}
