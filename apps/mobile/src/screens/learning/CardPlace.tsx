import { useSnapshotSelector } from "../../state/store";
import { MenuRow, RowGroup, showPrompt } from "../../ui";
import { deckChapters } from "./deckChapters";

/** Menu keys that no chapter can have: a chapter's name is its key behind "=". */
const NONE = "none";
const NEW = "new";
const keyOf = (chapter: string) => `=${chapter}`;

/** Where a card stands: its chapter (one of the deck's, a new one or none) and, with `onDeck`, the deck it moves to when saved. */
export function CardPlace({
  deckId,
  chapter,
  onChapter,
  onDeck,
}: {
  deckId: string;
  chapter: string | null;
  onChapter: (chapter: string | null) => void;
  onDeck?: (deckId: string) => void;
}) {
  const learning = useSnapshotSelector((s) => s.learning);
  const known = deckChapters(learning.notes(deckId))
    .map((group) => group.chapter)
    .filter(Boolean);
  const chapters = chapter && !known.includes(chapter) ? [...known, chapter] : known;
  const name = () =>
    showPrompt(
      "Neues Kapitel",
      undefined,
      [
        { text: "Abbrechen", style: "cancel" },
        { text: "Übernehmen", onPress: (title?: string) => title?.trim() && onChapter(title.trim()) },
      ],
      "plain-text",
    );
  return (
    <RowGroup>
      <MenuRow
        title="Kapitel"
        value={chapter ? keyOf(chapter) : NONE}
        options={[
          { key: NONE, label: "ohne" },
          ...chapters.map((title) => ({ key: keyOf(title), label: title })),
          { key: NEW, label: "Neues Kapitel …" },
        ]}
        onChange={(key) => (key === NEW ? name() : onChapter(key === NONE ? null : key.slice(1)))}
      />
      {onDeck && learning.decks.length > 1 ? (
        <MenuRow
          title="Stapel"
          value={deckId}
          options={learning.decks.map(({ deck }) => ({ key: deck.id, label: deck.title }))}
          onChange={onDeck}
        />
      ) : null}
    </RowGroup>
  );
}
