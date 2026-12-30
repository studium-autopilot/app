/**
 * The demo student's invented mailbox: senders, subjects and texts are made up (example.org addresses), the times follow the
 * clock. Bodies are written as the blocks the real mail reader produces, so the Postfach renders them the same way.
 */
import type { MailAddress, MailBlock, MailFolder, MailSpan } from "@studium-autopilot/uni";
import type { PdfPage } from "../documents/pdf";

export const DEMO_STUDENT: MailAddress = { name: "Alex Beispiel", address: "alex.beispiel@student.example.org" };

export interface DemoAttachment {
  fileName: string;
  header: string;
  pages: readonly PdfPage[];
}

/** A picture in the text of a mail, as base64. */
export interface DemoPicture {
  fileName: string;
  png: string;
}

export interface DemoMail {
  uid: number;
  folder: MailFolder;
  /** Null for a mail whose sender the server can't read (the edge mail, `edge/mail.ts`). */
  from: MailAddress | null;
  to: readonly MailAddress[];
  cc?: readonly MailAddress[];
  subject: string;
  /** Days before today (0: today) and the Berlin minute of arrival; today's never lies in the future. */
  daysAgo: number;
  minute: number;
  seen: boolean;
  answered?: boolean;
  flagged?: boolean;
  blocks: readonly MailBlock[];
  attachments?: readonly DemoAttachment[];
  picture?: DemoPicture;
  /** The mail it answers, by number: both belong to one conversation. */
  answers?: number;
  unsubscribe?: string;
}

const p = (...spans: (string | MailSpan)[]): MailBlock => ({
  kind: "paragraph",
  spans: spans.map((s) => (typeof s === "string" ? { text: s } : s)),
});
const item = (text: string, ordinal: number | null = null): MailBlock => ({
  kind: "item",
  spans: [{ text }],
  depth: 1,
  ordinal,
});
const quote = (text: string): MailBlock => ({ kind: "quote", spans: [{ text }], depth: 1 });

/** The student's own folder in the demo, beside those every mailbox has. */
export const DEMO_FOLDER: MailFolder = "box:Mail/Praktikum";

const FACHSCHAFT: MailAddress = { name: "Fachschaft Wirtschaftswissenschaft", address: "fachschaft@wiwi.example.org" };
const ILIAS: MailAddress = { name: "ILIAS Universität", address: "ilias-noreply@example.org" };
const EXAMS: MailAddress = { name: "Prüfungsamt Wirtschaftswissenschaft", address: "pruefungsamt@wiwi.example.org" };
const TUTOR: MailAddress = { name: "Lena Muster", address: "lena.muster@student.example.org" };
const LIBRARY: MailAddress = { name: "Universitätsbibliothek", address: "ausleihe@ub.example.org" };
const IT: MailAddress = { name: "Zentrum für Datenverarbeitung", address: "info@zdv.example.org" };
const CAREER: MailAddress = { name: "Career Service", address: "newsletter@career.example.org" };
const LECTURER: MailAddress = { name: "Dr. Jonas Beispiel", address: "jonas.beispiel@wiwi.example.org" };

export const DEMO_MAILS: readonly DemoMail[] = [
  {
    uid: 108,
    folder: "inbox",
    from: FACHSCHAFT,
    to: [DEMO_STUDENT],
    daysAgo: 0,
    minute: 8 * 60 + 12,
    seen: false,
    subject: "Einladung: Spieleabend der Fachschaft am Donnerstag",
    blocks: [
      p("Hallo zusammen,"),
      p(
        "am Donnerstag ab 19 Uhr laden wir euch zum Spieleabend in den Fachschaftsraum ein. Bringt gern eure Lieblingsspiele mit, für Getränke und Snacks ist gesorgt.",
      ),
      p("Mehr Infos findet ihr auf unserer Seite: ", {
        text: "https://fachschaft.example.org/spieleabend",
        href: "https://fachschaft.example.org/spieleabend",
      }),
      p("Bis Donnerstag!"),
      p("Eure Fachschaft"),
    ],
  },
  {
    uid: 107,
    folder: "inbox",
    from: ILIAS,
    to: [DEMO_STUDENT],
    daysAgo: 0,
    minute: 7 * 60 + 31,
    seen: false,
    subject: "[ILIAS] Neue Datei in S100 Mathematik: Übungsblatt 5",
    blocks: [
      p("In ", { text: "S100 Mathematik", bold: true }, " wurde eine neue Datei hinzugefügt:"),
      item("Übungsblatt 5 (PDF, 180 KB)"),
      p("Zum Kurs: ", {
        text: "https://ilias.example.org/goto/crs_100",
        href: "https://ilias.example.org/goto/crs_100",
      }),
      { kind: "rule" },
      p({ text: "Diese Mail wurde automatisch von ILIAS erzeugt.", italic: true }),
    ],
  },
  {
    uid: 106,
    folder: "inbox",
    from: EXAMS,
    to: [DEMO_STUDENT],
    daysAgo: 1,
    minute: 14 * 60 + 5,
    seen: false,
    flagged: true,
    subject: "Prüfungsanmeldung: Fristen und Hinweise für dieses Semester",
    blocks: [
      p("Liebe Studierende,"),
      p("die Anmeldung zu den Prüfungen dieses Semesters ist in Alma freigeschaltet. Bitte beachten Sie:"),
      item("Die Anmeldung ist nur innerhalb der Frist möglich.", 1),
      item("Eine Abmeldung ist bis eine Woche vor der Prüfung ohne Angabe von Gründen möglich.", 2),
      item("Prüfen Sie nach der Anmeldung Ihren Status unter „Belegungen und Prüfungsanmeldungen“.", 3),
      p("Alle Einzelheiten finden Sie im angehängten Merkblatt."),
      p("Mit freundlichen Grüßen"),
      p("Ihr Prüfungsamt"),
    ],
    attachments: [
      {
        fileName: "Merkblatt Prüfungsanmeldung.pdf",
        header: "Prüfungsamt Wirtschaftswissenschaft",
        pages: [
          {
            heading: "Merkblatt Prüfungsanmeldung",
            lines: [
              "1. Anmeldung in Alma innerhalb der Frist.",
              "2. Abmeldung bis eine Woche vor der Prüfung.",
              "3. Status unter „Belegungen“ prüfen.",
            ],
          },
        ],
      },
    ],
  },
  {
    uid: 105,
    folder: "inbox",
    from: TUTOR,
    to: [DEMO_STUDENT],
    daysAgo: 2,
    minute: 18 * 60 + 47,
    seen: true,
    answered: true,
    subject: "Tutorium B180 fällt am Freitag aus",
    blocks: [
      p("Hi Alex,"),
      p(
        "das Tutorium am Freitag fällt leider aus. Wir holen es in der Woche danach am Montag um 16 Uhr nach, gleicher Raum.",
      ),
      p("Viele Grüße"),
      p("Lena"),
    ],
  },
  {
    uid: 104,
    folder: "inbox",
    from: LIBRARY,
    to: [DEMO_STUDENT],
    daysAgo: 4,
    minute: 6 * 60 + 2,
    seen: true,
    subject: "Leihfrist endet in 3 Tagen: 1 Medium",
    blocks: [
      p("Die Leihfrist für folgendes Medium endet bald:"),
      item("Einführung in die Volkswirtschaftslehre, 9. Auflage"),
      p("Sie können die Frist in Ihrem Konto verlängern: ", {
        text: "https://ub.example.org/konto",
        href: "https://ub.example.org/konto",
      }),
    ],
  },
  {
    uid: 103,
    folder: "inbox",
    from: IT,
    to: [DEMO_STUDENT],
    daysAgo: 6,
    minute: 11 * 60 + 20,
    seen: true,
    subject: "Wartungsarbeiten am Samstag, 7 bis 12 Uhr",
    blocks: [
      p(
        "Am Samstag zwischen 7 und 12 Uhr sind E-Mail, ILIAS und Alma wegen Wartungsarbeiten zeitweise nicht erreichbar.",
      ),
      p("Wir bitten um Verständnis."),
    ],
  },
  {
    uid: 102,
    folder: "inbox",
    from: CAREER,
    unsubscribe: "https://career.example.org/newsletter/abmelden",
    to: [DEMO_STUDENT],
    daysAgo: 9,
    minute: 9 * 60,
    seen: true,
    subject: "Newsletter: Praktikumsbörse, Bewerbungsfoto-Tag und Workshops",
    blocks: [
      { kind: "heading", spans: [{ text: "Praktikumsbörse" }] },
      p("Über 40 Unternehmen stellen sich vor. ", { text: "Zur Anmeldung", href: "https://career.example.org/boerse" }),
      { kind: "heading", spans: [{ text: "Bewerbungsfoto-Tag" }] },
      p("Kostenlose Bewerbungsfotos am Mittwoch im Foyer der Bibliothek."),
      { kind: "heading", spans: [{ text: "Workshops" }] },
      item("Lebenslauf und Anschreiben"),
      item("Vorstellungsgespräche üben"),
    ],
  },
  {
    uid: 101,
    folder: "inbox",
    from: LECTURER,
    to: [DEMO_STUDENT],
    daysAgo: 12,
    minute: 16 * 60 + 15,
    seen: true,
    subject: "Folien zur Vorlesung B110, Woche 3",
    blocks: [
      p("Liebe Studierende,"),
      p("anbei die Folien der dritten Woche, mit den korrigierten Beispielen auf S. 12."),
      p("Beste Grüße"),
      p("Jonas Beispiel"),
    ],
    attachments: [
      {
        fileName: "B110 Woche 3.pdf",
        header: "B110 Grundlagen der Betriebswirtschaftslehre",
        pages: [
          {
            heading: "Woche 3: Unternehmensziele",
            lines: ["Formal- und Sachziele", "Zielbeziehungen: komplementär, konkurrierend, indifferent"],
          },
          { heading: "Beispiele", lines: ["Gewinn und Marktanteil", "Kosten und Qualität"] },
        ],
      },
    ],
  },
  {
    uid: 12,
    folder: "sent",
    from: DEMO_STUDENT,
    to: [TUTOR],
    daysAgo: 2,
    minute: 19 * 60 + 3,
    seen: true,
    answers: 105,
    subject: "Re: Tutorium B180 fällt am Freitag aus",
    blocks: [
      p("Hi Lena,"),
      p("danke für Bescheid, Montag passt mir."),
      p("Viele Grüße"),
      p("Alex"),
      p("Am Samstag, 18:47 schrieb Lena Muster:"),
      quote("das Tutorium am Freitag fällt leider aus."),
    ],
  },
  {
    uid: 11,
    folder: "sent",
    from: DEMO_STUDENT,
    to: [EXAMS],
    daysAgo: 15,
    minute: 10 * 60 + 40,
    seen: true,
    subject: "Frage zur Anrechnung von Schlüsselqualifikationen",
    blocks: [
      p("Sehr geehrte Damen und Herren,"),
      p("kann ich den Sprachkurs aus dem letzten Semester als Schlüsselqualifikation anrechnen lassen?"),
      p("Viele Grüße"),
      p("Alex Beispiel"),
    ],
  },
  {
    uid: 3,
    folder: "drafts",
    from: DEMO_STUDENT,
    to: [LECTURER],
    daysAgo: 1,
    minute: 21 * 60 + 15,
    seen: true,
    subject: "Frage zu Aufgabe 2",
    blocks: [p("Sehr geehrter Herr Beispiel,"), p("bei Aufgabe 2 ist mir nicht klar, ob")],
  },
  {
    uid: 2,
    folder: DEMO_FOLDER,
    from: { name: "Mara Beispiel", address: "mara.beispiel@firma.example.org" },
    to: [DEMO_STUDENT],
    daysAgo: 20,
    minute: 13 * 60 + 25,
    seen: true,
    subject: "Praktikum im Frühjahr: nächste Schritte",
    blocks: [
      p("Hallo Alex,"),
      p("danke für das gute Gespräch. Den Vertrag schicke ich dir in den nächsten Tagen zu."),
      p("Viele Grüße"),
      p("Mara"),
    ],
  },
];
