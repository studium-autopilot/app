import { semesterModules } from "@studium-autopilot/core";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { DeckRow, LearningSnapshot } from "../../state/learning";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { deckTitle, moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { ModuleLine } from "../shared/ModuleLine";
import { noteMeta, noteTitle } from "./cardText";
import { deckChapters } from "./deckChapters";
import { deckHead } from "./deckHead";
import { CardStats } from "./CardStats";
import { CHECK_LABEL } from "./checkText";
import { checkCards, importCards, learn, newCard, openDeckMenu, openPracticeMenu } from "./deckMenus";
import {
  Button,
  Card,
  count,
  DenseRow,
  EmptyState,
  RowGroup,
  type RowState,
  Screen,
  Section,
  SPACE,
  textScale,
  Txt,
  TYPE,
  useTheme,
  useToast,
} from "../../ui";
import { goBack } from "../../runtime/navigation";

/** At most two states per card, as coloured words before its meta: suspended and leech, from the note's cards. */
function noteStates(learning: LearningSnapshot, noteId: string): RowState[] {
  const cards = learning.noteCards(noteId);
  return [
    ...(cards.some((c) => c.status === "suspended") ? [{ label: "ausgesetzt" }] : []),
    ...(cards.some((c) => c.leech) ? [{ label: "schwierig", tone: "bad" as const }] : []),
  ];
}

/** The deck's menu with this semester's modules to move it to. */
function useDeckMenu(row: DeckRow | undefined, onDeleted?: () => void) {
  const { study, timetable } = useSnapshotSelector((s) => ({ study: s.study, timetable: s.timetable }), shallowEqual);
  const actions = useActions();
  const { today } = useNow();
  return () => row && openDeckMenu(row, semesterModules(study, today, timetable), actions, onDeleted);
}

/**
 * One deck on its own screen: the deck name as title ("Karteikarten S100" for one named as its module), its module under it, "+"
 * and the deck menu at the title's end. A deck made in one tap (`draft`, from `DecksEmpty`) goes again when the student leaves
 * it without a card, so a stray tap leaves nothing behind; a card form or import on top doesn't leave it.
 */
export function DeckScreen() {
  const { deckId, draft } = useLocalSearchParams<{ deckId: string; draft?: string }>();
  const { learning, study } = useSnapshotSelector((s) => ({ learning: s.learning, study: s.study }), shallowEqual);
  const actions = useActions();
  const row = learning.decks.find((d) => d.deck.id === deckId);
  const menu = useDeckMenu(row, () => goBack("/karteikarten"));
  useEffect(
    () => (draft && deckId ? () => void actions.learning.discardEmptyDeck(deckId) : undefined),
    [actions, deckId, draft],
  );
  if (!row || !deckId) {
    return (
      <Screen head={{ title: "Stapel", back: true }}>
        <EmptyState text="Diesen Stapel gibt es nicht mehr." />
      </Screen>
    );
  }
  const title = deckTitle(study.catalog, row.deck);
  const code = row.deck.moduleCode;
  return (
    <Screen
      head={{
        // The page title's size as on every page; a long name wraps (review o1 #22: the smaller serif stood out on the iPad).
        title,
        back: true,
        // Whose deck it is, as a folder and a session say it (review o2 #20: opened from Lernplan the page named no module).
        below: code ? <ModuleLine code={code} text={moduleLabel(study.catalog, code)} /> : undefined,
        actions: [
          { icon: "plus", label: "Neue Karte", onPress: () => newCard(deckId) },
          { icon: "ellipsis.circle", label: "Stapel", onPress: menu },
        ],
      }}
    >
      <DeckDetail deckId={deckId} />
    </Screen>
  );
}

/** The deck's contents, one under another on every screen: Lernen, Üben and "noch 10 neue", statistics, the cards by chapter. */
function DeckDetail({ deckId }: { deckId: string }) {
  const learning = useSnapshotSelector((s) => s.learning);
  const actions = useActions();
  const toast = useToast();
  const { categories } = useTheme();
  const row = learning.decks.find((d) => d.deck.id === deckId);
  const notes = useMemo(() => learning.notes(deckId), [learning, deckId]);
  const stats = useMemo(() => learning.stats(deckId), [learning, deckId]);
  const groups = useMemo(() => deckChapters(notes), [notes]);
  const { fontScale } = useWindowDimensions();
  // The card's inner width, from its buttons' row, which spans it.
  const [room, setRoom] = useState<number | null>(null);
  if (!row) return null;
  const today = row.dueCount + row.learningCount + row.newCount;
  const checkable = learning.check({ deckId }).open;
  const chapters = groups.map((group) => group.chapter);
  const { label, counts, beside } = deckHead(row, stats.leeches, {
    room,
    labelSize: TYPE.caps * textScale("caps", fontScale),
    metaSize: TYPE.meta * textScale("meta", fontScale),
  });
  const countsLine = (
    <Txt variant="meta" tone="muted" style={beside ? styles.counts : null}>
      {counts}
    </Txt>
  );
  const moreNew = async () => {
    const freed = await actions.learning.moreNewCards(deckId);
    toast({
      text: freed ? `${count(freed, "neue Karte", "neue Karten")} mehr für heute.` : "Keine neuen Karten mehr.",
    });
  };

  // A deck without cards offers the two ways to fill it instead of learning and practising nothing.
  const actionsCard = !row.cardCount ? (
    <Card label="Noch keine Karten">
      <View style={styles.buttons}>
        <Button label="Neue Karte" variant="main" icon="plus" onPress={() => newCard(deckId)} />
        <Button label="Importieren" icon="square.and.arrow.down" onPress={() => importCards(deckId)} />
      </View>
    </Card>
  ) : (
    // The deck's counts share the label's line where they fit: a line of their own pushed the cards a row further down.
    <Card label={label} accessory={beside ? countsLine : undefined}>
      {beside ? null : countsLine}
      <View style={styles.buttons} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        {today ? <Button label="Lernen" variant="main" icon="play.fill" onPress={() => learn(deckId)} /> : null}
        {checkable ? (
          <Button
            label={CHECK_LABEL}
            icon="checkmark.seal"
            variant={today ? "normal" : "main"}
            onPress={() => checkCards({ deck: deckId })}
          />
        ) : null}
        <Button
          label="Üben"
          icon="repeat"
          onPress={() => openPracticeMenu(deckId, chapters.filter(Boolean), stats.leeches)}
        />
        {row.heldBack ? (
          <Button label="Noch 10 neue" icon="plus" variant="quiet" onPress={() => void moreNew()} />
        ) : null}
      </View>
    </Card>
  );
  const statsCard = row.cardCount ? <CardStats deckId={deckId} label="Statistik" color={categories.learning} /> : null;
  const cards = (
    <Section sections>
      {groups.map(({ chapter, notes: inChapter }) => (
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
    </Section>
  );
  return (
    <Section sections>
      {actionsCard}
      {statsCard}
      {cards}
    </Section>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", gap: SPACE.s, flexWrap: "wrap" },
  counts: { flexShrink: 1, textAlign: "right" },
});
