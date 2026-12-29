/**
 * `saMail=many` (web harness only): a mailbox of a real one's size, the demo's own mails on top and invented older ones under
 * them, some with the long names and compounds real senders have. All example.org.
 */
import type { MailAddress } from "@studium-autopilot/uni";
import { DEMO_MAILS, DEMO_STUDENT, type DemoMail } from "./mails";

const person = (name: string, local: string): MailAddress => ({ name, address: `${local}@example.org` });

const KINDS: readonly { from: MailAddress; subject: (n: number) => string; text: string }[] = [
  {
    from: person("ILIAS Universität", "ilias-noreply"),
    subject: (n) => `[ILIAS] Neue Datei in S220 Quantitative Methoden: Übungsblatt ${n}`,
    text: "Im Kurs liegt eine neue Datei.",
  },
  {
    from: person(
      "Studiengangskoordination Wirtschaftswissenschaft",
      "studiengangskoordination.wirtschaftswissenschaft",
    ),
    subject: (n) => `Rückmeldefrist und Semesterbeitrag, Erinnerung ${n}`,
    text: "Bitte überweisen Sie den Semesterbeitrag rechtzeitig.",
  },
  {
    from: person("Erika Musterfrau", "erika.musterfrau"),
    subject: (n) => `Lerngruppe Mikro, Treffen ${n}`,
    text: "Passt euch Dienstag um 16 Uhr in der Bibliothek?",
  },
  {
    from: person("Universitätsbibliothek", "ausleihe"),
    subject: () => "Benachrichtigung zu Ihrer Vormerkung: Wahrscheinlichkeitsrechnung und Schließende Statistik",
    text: "Das vorgemerkte Medium liegt für Sie bereit.",
  },
];

/** The demo's mails with higher numbers, and invented ones below them until the inbox holds `inbox` mails. */
export function manyMails(inbox: number): readonly DemoMail[] {
  const own = DEMO_MAILS.map((mail) => ({
    ...mail,
    uid: mail.uid + 1000,
    ...(mail.answers !== undefined ? { answers: mail.answers + 1000 } : {}),
  }));
  const missing = inbox - own.filter((mail) => mail.folder === "inbox").length;
  const older = Array.from({ length: missing }, (_, i): DemoMail => {
    const kind = KINDS[i % KINDS.length]!;
    return {
      uid: missing - i,
      folder: "inbox",
      from: kind.from,
      to: [DEMO_STUDENT],
      subject: kind.subject(missing - i),
      daysAgo: 13 + Math.floor(i / 2),
      minute: i % 2 ? 9 * 60 : 15 * 60 + 30,
      seen: true,
      blocks: [{ kind: "paragraph", spans: [{ text: kind.text }] }],
    };
  });
  return [...own, ...older];
}
