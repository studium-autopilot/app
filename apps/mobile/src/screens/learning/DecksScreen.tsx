import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { DenseRow, RowGroup, Screen, useTheme } from "../../ui";
import { AssistantChangesLine } from "./AssistantChangesLine";
import { DeckArrivalsLine } from "./DeckArrivalsLine";
import { chooseFrom, importCards } from "./deckMenus";
import { DecksEmpty } from "./DecksEmpty";
import { DeckList, NewDeckSheet } from "./DeckList";
import { LearningOptionsSheet } from "./LearningOptionsSheet";
import { sentDeckMeta, sentDeckModule, sentDeckTitle } from "./sentDeckText";
import { useCodeBlock } from "./useCodeBlock";

/** A `draft` deck, made in one tap, goes again when the student leaves it without a card (`DeckScreen`). */
const open = (deckId: string, draft = false) =>
  router.push({ pathname: "/karteikarten/[deckId]", params: draft ? { deckId, draft: "1" } : { deckId } });

/**
 * Karteikarten: the decks with one "Lernen" for all, a tap opens a deck (on the iPad too: one column, Philip 11.11.). "+" adds a
 * deck or takes the decks and their history over from Obsidian; the slider symbol opens the Lernoptionen. Without decks the page
 * offers a deck per module of this semester and the imports (`DecksEmpty`), and the bar stays empty: its two symbols only
 * repeated that. A deck an assistant sent and the app added on its own (consent 4) is named first, by the line with Rückgängig
 * (`DeckArrivalsLine`); below consent 4 it comes first as a row that opens it (`/ki-stapel`), and nothing of it is in the app
 * before Übernehmen. With a link, the page asks the server for one when it gets focus and the server's last word is a minute old.
 */
export function DecksScreen() {
  const { learning, connector } = useSnapshotSelector(
    (s) => ({ learning: s.learning, connector: s.connector }),
    shallowEqual,
  );
  const actions = useActions();
  const { linked } = connector;
  useFocusEffect(useCallback(() => void (linked && actions.connector.checkSentDecks()), [actions, linked]));
  const [creating, setCreating] = useState(false);
  // After "Neuer Stapel": open the new deck, or go on to import cards into it.
  const [then, setThen] = useState<"open" | "import">("open");
  const create = (next: "open" | "import") => {
    setThen(next);
    setCreating(true);
  };
  const [options, setOptions] = useState(false);
  const add = () =>
    chooseFrom(undefined, [
      { label: "Neuer Stapel", onPress: () => create("open") },
      {
        label: "Aus Obsidian übernehmen",
        onPress: () => router.push({ pathname: "/import", params: { obsidian: "1" } }),
      },
    ]);
  const empty = !learning.decks.length;
  return (
    <>
      <Screen
        head={{
          title: "Karteikarten",
          actions: empty
            ? undefined
            : [
                { icon: "slider.horizontal.3", label: "Lernoptionen", onPress: () => setOptions(true) },
                { icon: "plus", label: "Stapel hinzufügen", onPress: add },
              ],
        }}
      >
        <AssistantChangesLine decks />
        <DeckArrivalsLine />
        <SentDecks />
        {empty ? (
          <DecksEmpty onCreate={() => create("open")} onImport={() => create("import")} onOpen={open} />
        ) : (
          <DeckList onOpen={open} />
        )}
      </Screen>
      <LearningOptionsSheet visible={options} onClose={() => setOptions(false)} />
      <NewDeckSheet
        visible={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          open(id);
          if (then === "import") importCards(id);
        }}
      />
    </>
  );
}

/**
 * The deck an assistant sent, waiting for Übernehmen or Verwerfen: its name (once opened), sender and cards, with its module's
 * block as a deck row has it when the student has that module.
 */
function SentDecks() {
  const { connector, study } = useSnapshotSelector((s) => ({ connector: s.connector, study: s.study }), shallowEqual);
  const { categories } = useTheme();
  const codeBlock = useCodeBlock();
  if (!connector.decks.length) return null;
  return (
    <RowGroup label="Von deinem Assistenten">
      {connector.decks.map((row) => {
        const code = row.opened !== null && row.opened !== "broken" ? sentDeckModule(row.opened, study.catalog) : null;
        return (
          <DenseRow
            key={row.id}
            title={sentDeckTitle(row)}
            block={code ? codeBlock(code) : { symbol: "tray.and.arrow.down", color: categories.learning }}
            states={row.opened === "broken" ? [{ label: "ließ sich nicht öffnen", tone: "warn" }] : undefined}
            meta={sentDeckMeta(row)}
            end={{ kind: "chevron" }}
            onPress={() => router.push({ pathname: "/ki-stapel", params: { id: row.id } })}
          />
        );
      })}
    </RowGroup>
  );
}
