import { router } from "expo-router";
import { memo, useMemo, useState } from "react";
import type { LearningSnapshot } from "../../state/learning";
import { useSnapshotSelector } from "../../state/store";
import { count, DenseRow, EmptyState, RowGroup, type RowState, Section } from "../../ui";
import { noteMeta, noteTitle } from "./cardText";
import { deckChapters } from "./deckChapters";
import { firstCards, matchingNotes } from "./deckSearch";

/** At most two states per card, as coloured words before its meta: suspended and leech, from the note's cards. */
function noteStates(learning: LearningSnapshot, noteId: string): RowState[] {
  const cards = learning.noteCards(noteId);
  return [
    ...(cards.some((c) => c.status === "suspended") ? [{ label: "ausgesetzt" }] : []),
    ...(cards.some((c) => c.leech) ? [{ label: "schwierig", tone: "bad" as const }] : []),
  ];
}

/** Rows drawn at first: a deck of a thousand cards opened with a second of nothing. */
const FIRST_ROWS = 100;

/** A deck's cards by chapter, those with every word of `query` on either side; the rows after the first hundred come on a tap. */
export const DeckCards = memo(function DeckCards({ deckId, query }: { deckId: string; query: string }) {
  const learning = useSnapshotSelector((s) => s.learning);
  const notes = useMemo(() => learning.notes(deckId), [learning, deckId]);
  const [all, setAll] = useState(false);
  const found = useMemo(() => matchingNotes(notes, query), [notes, query]);
  const shown = useMemo(() => firstCards(deckChapters(found), all ? Infinity : FIRST_ROWS), [found, all]);
  const more = found.length - FIRST_ROWS;
  return (
    <Section sections>
      {!found.length && query.trim() ? <EmptyState text={`Keine Karte mit „${query.trim()}“.`} /> : null}
      {shown.map(({ chapter, notes: inChapter }) => (
        <RowGroup key={chapter || "none"} label={chapter || undefined}>
          {inChapter.map((note) => (
            <DenseRow
              key={note.id}
              title={noteTitle(note)}
              states={noteStates(learning, note.id)}
              meta={noteMeta(note)}
              end={{ kind: "chevron" }}
              onPress={() => router.push({ pathname: "/karte", params: { deck: deckId, note: note.id } })}
            />
          ))}
        </RowGroup>
      ))}
      {!all && more > 0 ? (
        <RowGroup>
          <DenseRow title={`${count(more, "weitere Karte", "weitere Karten")} zeigen`} onPress={() => setAll(true)} />
        </RowGroup>
      ) : null}
    </Section>
  );
});
