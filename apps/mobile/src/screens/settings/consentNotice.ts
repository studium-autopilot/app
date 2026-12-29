/**
 * What a student who linked under an older consent is told once: what the consent (`consentText.ts`) says now that it didn't then,
 * in its own words, so a notice can't promise less than the consent does.
 */
import {
  CARD_DAYS,
  CARD_READS,
  CHANGES,
  DECK_STATS,
  DELETES,
  EDITS,
  NO_ACCOUNT,
  NO_FILES,
  PAGE_READS,
  PAGES,
  PLAN,
  PLAN_SHARE,
  SENDS,
  TEXT_READS,
} from "./consentText";

/** What version 4 changed about decks. */
const ARRIVING =
  "Ein Kartenstapel, den dein Assistent schickt, kommt jetzt von selbst als neuer Stapel dazu, ohne „Übernehmen“.";

/** What version 5 added: the documents' text, in the reading part's words. */
const TEXT_NEW = `Dein Assistent liest jetzt auch ${TEXT_READS.replace(/^Den /, "den ")}`;

/** What version 6 added: deleting decks. */
const DELETES_NEW = "Dein Assistent kann jetzt Kartenstapel löschen, mit „Rückgängig“ in der App.";

/** What version 7 names: always sent, so nothing is new but the words. */
const ALWAYS_READ =
  "Dein Assistent bekommt auch deine Zielnote, den wievielten Versuch du bei einem Modul hast, für welches Semester du es planst " +
  "und wo es zählt, deine gewählte Variante, deine Lernzeit für heute und welche Termine du als erledigt markiert hast. Das war " +
  "schon so, stand aber nicht in „Was dein Assistent darf“.";

/** What version 8 added: the cards themselves, read and changed. */
const CARDS_NEW =
  "Dein Assistent liest jetzt auch deine Karteikarten selbst und kann einzelne Karten hinzufügen, umschreiben und löschen, mit " +
  "„Rückgängig“ in der App.";
const CARDS_READ = `Was er von deinen Karten liest: ${CARD_READS} Dazu, ${CARD_DAYS}.`;

/** What version 9 added: the student's own pages. */
const PAGES_NEW =
  "Dein Assistent kann dir jetzt eigene Seiten vorschlagen, etwa für deine Abschlussarbeit oder eine Leseliste, und lesen, was du dort " +
  "einträgst.";
const PAGES_READ = `Was er von deinen Seiten liest: ${PAGE_READS}`;

/** The parts a notice repeats in full, under their labels. */
const PARTS = {
  "Was dein Assistent dir schicken kann": SENDS,
  "Was dein Assistent im Lernplan ändern kann": PLAN,
  "Was dein Assistent löschen kann": DELETES,
  "Was dein Assistent an deinen Karten ändern kann": EDITS,
  "Was dein Assistent mit eigenen Seiten machen kann": PAGES,
  "Was nicht dabei ist": `${NO_ACCOUNT}, die ${NO_FILES} und deine Matrikelnummer.`,
} as const;
type Part = keyof typeof PARTS;
const DECKS_IN: Part = "Was dein Assistent dir schicken kann";
const IN_PLAN: Part = "Was dein Assistent im Lernplan ändern kann";
const DECKS_OUT: Part = "Was dein Assistent löschen kann";
const CARD_EDITS: Part = "Was dein Assistent an deinen Karten ändern kann";
const ON_PAGES: Part = "Was dein Assistent mit eigenen Seiten machen kann";
const STAYS: Part = "Was nicht dabei ist";

/** A notice: a lead that ends with all the assistant can change, what it reads, then the parts new to this student in full. */
const notice = (title: string, lead: readonly string[], reads: readonly string[], parts: readonly Part[]) => ({
  title,
  message: [[...lead, CHANGES].join(" "), ...reads, ...parts.map((part) => `${part}: ${PARTS[part]}`)].join("\n\n"),
});

/**
 * The one-time notice for a student who agreed to, or was told of, version `from`. From 8 their own pages are new; from 7 also the
 * cards themselves; from 6 also
 * what version 7 only named; from 5 also deleting decks; from 4 also the documents' text; from 3 also how a deck comes in; from 2
 * also the Lernplan; from 1 also each deck's statistics. What stays out stands in every one, since the cards were in it before.
 */
export function consentNotice(from: number): { title: string; message: string } {
  const plan = `Dein Assistent sieht deinen Lernplan jetzt mit seinen Kapiteln, deinen Haken und ${PLAN_SHARE}.`;
  const reads = [CARDS_READ, PAGES_READ, ALWAYS_READ];
  if (from >= 8) return notice("Neu: Eigene Seiten", [PAGES_NEW], [PAGES_READ], [ON_PAGES, STAYS]);
  if (from >= 7)
    return notice(
      "Neu: Karten lesen und ändern",
      [CARDS_NEW, PAGES_NEW],
      [CARDS_READ, PAGES_READ],
      [CARD_EDITS, ON_PAGES, STAYS],
    );
  if (from >= 6)
    return notice("Neu: Karten lesen und ändern", [CARDS_NEW, PAGES_NEW], reads, [CARD_EDITS, ON_PAGES, STAYS]);
  if (from >= 5)
    return notice("Neu: Karten und Kartenstapel", [CARDS_NEW, DELETES_NEW, PAGES_NEW], reads, [
      CARD_EDITS,
      DECKS_OUT,
      ON_PAGES,
      STAYS,
    ]);
  if (from >= 4)
    return notice("Neu: Unterlagen und Karteikarten", [CARDS_NEW, TEXT_NEW, DELETES_NEW, PAGES_NEW], reads, [
      CARD_EDITS,
      DECKS_OUT,
      ON_PAGES,
      STAYS,
    ]);
  const parts = [DECKS_IN, CARD_EDITS, DECKS_OUT, ON_PAGES, STAYS];
  if (from >= 3)
    return notice(
      "Neu: Unterlagen und Karteikarten",
      [CARDS_NEW, ARRIVING, TEXT_NEW, DELETES_NEW, PAGES_NEW],
      reads,
      parts,
    );
  const title = "Neu: Unterlagen, Lernplan und Karteikarten";
  if (from >= 2)
    return notice(title, [plan, CARDS_NEW, ARRIVING, TEXT_NEW, DELETES_NEW, PAGES_NEW], reads, [IN_PLAN, ...parts]);
  const stats = `Dein Assistent sieht jetzt auch, wie gut du jeden Stapel kannst. Dazu je Stapel: ${DECK_STATS}.`;
  const lead = [stats, plan, "Er kann dir Kartenstapel schicken.", CARDS_NEW, TEXT_NEW, DELETES_NEW, PAGES_NEW];
  return notice(title, lead, reads, [IN_PLAN, ...parts]);
}
