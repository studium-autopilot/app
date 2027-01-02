import { semesterModules } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { memo, type RefObject, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { type ScrollViewInstance, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DeckRow } from "../../state/learning";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { deckTitle, moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { ModuleLine } from "../shared/ModuleLine";
import { DeckCards } from "./DeckCards";
import { deckChapters } from "./deckChapters";
import { deckHead } from "./deckHead";
import { hasSearch } from "./deckSearch";
import { CardStats } from "./CardStats";
import { CHECK_LABEL } from "./checkText";
import { checkCards, importCards, learn, newCard, openDeckMenu, openPracticeMenu } from "./deckMenus";
import { DeckExamLine } from "./DeckExamLine";
import { openShareMenu } from "./shareDeck";
import {
  Button,
  Card,
  count,
  EmptyState,
  Screen,
  SearchField,
  Section,
  SPACE,
  textScale,
  Txt,
  TYPE,
  useTheme,
  useToast,
} from "../../ui";
import { goBack } from "../../runtime/navigation";

/** The deck's menu with this semester's modules to move it to. */
function useDeckMenu(row: DeckRow | undefined, onDeleted?: () => void) {
  const { study, timetable, learning } = useSnapshotSelector(
    (s) => ({ study: s.study, timetable: s.timetable, learning: s.learning }),
    shallowEqual,
  );
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  return () =>
    row &&
    openDeckMenu(row, semesterModules(study, today, timetable), actions, {
      share: () => openShareMenu(row, learning.notes(row.deck.id), toast),
      ...(onDeleted ? { deleted: onDeleted } : {}),
    });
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
  const page = useRef<ScrollViewInstance>(null);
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
      keyboard
      scrollRef={page}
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
      <DeckDetail deckId={deckId} page={page} />
    </Screen>
  );
}

/**
 * The deck's contents, one under another on every screen: what to do with it, the search of a longer deck, the cards by chapter. A
 * search takes the page for itself, from its top: under the rest, field and finds lay beneath the keyboard. It does so when the
 * keyboard comes, not at the first letter, and the cards follow the letters in their own time: a page drawn anew while a student
 * types fast made an iPhone lose letters.
 */
function DeckDetail({ deckId, page }: { deckId: string; page: RefObject<ScrollViewInstance | null> }) {
  const learning = useSnapshotSelector((s) => s.learning);
  const cards = useMemo(() => learning.notes(deckId).length, [learning, deckId]);
  const [query, setQuery] = useState("");
  const wanted = useDeferredValue(query);
  const [typing, setTyping] = useState(false);
  const searching = typing || query !== "";
  const { top } = useSafeAreaInsets();
  useEffect(() => {
    if (searching) page.current?.scrollTo({ y: -top, animated: false });
  }, [searching, page, top]);
  return (
    <Section sections>
      {searching ? null : <DeckActions deckId={deckId} />}
      {hasSearch(cards, query) ? (
        <SearchField value={query} onChange={setQuery} onKeyboard={setTyping} placeholder="In diesem Stapel suchen" />
      ) : null}
      <DeckCards deckId={deckId} query={wanted} />
    </Section>
  );
}

/** Lernen, Üben and "noch 10 neue", then the statistics. */
const DeckActions = memo(function DeckActions({ deckId }: { deckId: string }) {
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
      <DeckExamLine row={row} />
    </Card>
  );
  const statsCard = row.cardCount ? <CardStats deckId={deckId} label="Statistik" color={categories.learning} /> : null;
  return (
    <Section sections>
      {actionsCard}
      {statsCard}
    </Section>
  );
});

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", gap: SPACE.s, flexWrap: "wrap" },
  counts: { flexShrink: 1, textAlign: "right" },
});
