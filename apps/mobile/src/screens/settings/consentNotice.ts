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

/** What version 9 added: chapters for a module that has none. */
const LISTS_NEW =
  "Dein Assistent kann jetzt deinen Lernplan mit dir einrichten: Er legt Kapitel für Module an, die noch keine haben, mit " +
  "„Rückgängig“ in der App. Dafür sieht er, welche das sind.";

/** The parts a notice repeats in full, under their labels. */
const PARTS = {
  "Was dein Assistent dir schicken kann": SENDS,
  "Was dein Assistent im Lernplan ändern kann": PLAN,
  "Was dein Assistent löschen kann": DELETES,
  "Was dein Assistent an deinen Karten ändern kann": EDITS,
  "Was nicht dabei ist": `${NO_ACCOUNT}, die ${NO_FILES} und deine Matrikelnummer.`,
} as const;
type Part = keyof typeof PARTS;
const DECKS_IN: Part = "Was dein Assistent dir schicken kann";
const IN_PLAN: Part = "Was dein Assistent im Lernplan ändern kann";
const DECKS_OUT: Part = "Was dein Assistent löschen kann";
const CARD_EDITS: Part = "Was dein Assistent an deinen Karten ändern kann";
const STAYS: Part = "Was nicht dabei ist";

/** A notice: a lead that ends with all the assistant can change, what it reads, then the parts new to this student in full. */
const notice = (title: string, lead: readonly string[], reads: readonly string[], parts: readonly Part[]) => ({
  title,
  message: [[...lead, CHANGES].join(" "), ...reads, ...parts.map((part) => `${part}: ${PARTS[part]}`)].join("\n\n"),
});

/**
 * The one-time notice for a student who agreed to, or was told of, version `from`. From 8 chapters for a module without any are new;
 * from 7 also the cards themselves; from 6 also
 * what version 7 only named; from 5 also deleting decks; from 4 also the documents' text; from 3 also how a deck comes in; from 2
 * also the Lernplan; from 1 also each deck's statistics. What stays out stands in every one, since the cards were in it before.
 */
export function consentNotice(from: number): { title: string; message: string } {
  const plan = `Dein Assistent sieht deinen Lernplan jetzt mit seinen Kapiteln, deinen Haken und ${PLAN_SHARE}.`;
  const reads = [CARDS_READ, ALWAYS_READ];
  if (from >= 8) return notice("Neu: Lernplan einrichten", [LISTS_NEW], [], [IN_PLAN, STAYS]);
  if (from >= 6)
    return notice("Neu: Lernplan und Karten", [LISTS_NEW, CARDS_NEW], from >= 7 ? [CARDS_READ] : reads, [
      IN_PLAN,
      CARD_EDITS,
      STAYS,
    ]);
  const edits = [IN_PLAN, CARD_EDITS, DECKS_OUT, STAYS];
  if (from >= 5) return notice("Neu: Lernplan und Karten", [LISTS_NEW, CARDS_NEW, DELETES_NEW], reads, edits);
  const title = "Neu: Unterlagen, Lernplan und Karteikarten";
  if (from >= 4) return notice(title, [LISTS_NEW, CARDS_NEW, TEXT_NEW, DELETES_NEW], reads, edits);
  const parts = [IN_PLAN, DECKS_IN, CARD_EDITS, DECKS_OUT, STAYS];
  if (from >= 3) return notice(title, [LISTS_NEW, CARDS_NEW, ARRIVING, TEXT_NEW, DELETES_NEW], reads, parts);
  if (from >= 2) return notice(title, [plan, LISTS_NEW, CARDS_NEW, ARRIVING, TEXT_NEW, DELETES_NEW], reads, parts);
  const stats = `Dein Assistent sieht jetzt auch, wie gut du jeden Stapel kannst. Dazu je Stapel: ${DECK_STATS}.`;
  const lead = [stats, plan, LISTS_NEW, "Er kann dir Kartenstapel schicken.", CARDS_NEW, TEXT_NEW, DELETES_NEW];
  return notice(title, lead, reads, parts);
}
