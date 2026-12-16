/**
 * The words `study_progress` puts beside its numbers: notes a result carries only where they apply, so that its numbers aren't
 * read as more than they are. The tools' descriptions and hints stay in text.ts.
 */

/** Sentences a result carries only where they apply. */
export const NOTES = {
  punkte:
    'scale "punkte": juristische Punkte, 0 to 18, higher is better, passed from 4. They are not German grades (1,0 to 5,0): give ' +
    "them in Punkte and never convert them.",
  noOverall:
    "There is no Gesamtnote: the Prüfungsordnungen don't set how a Fachnote in Punkte counts in it; the Prüfungsamt decides. Give each part's " +
    "Fachnote (grade.parts) on its own scale; never convert, combine or average them into one.",
} as const;
