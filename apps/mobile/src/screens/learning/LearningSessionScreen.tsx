import { reviewGapDays, type CardState, type Rating } from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { desktopScreens } from "../../native/desktopPlatform";
import type { LearningScope, LearningSession, LearningSessionSnapshot } from "../../state/learning";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { count, inInterval, interval, joinParts } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { RATING_LABEL } from "../../ui/labels";
import { headTop } from "../../ui/layout";
import { reviewKey } from "../../ui/pageKeys";
import { Txt } from "../../ui/Text";
import { DISABLED_OPACITY, PRESSED_OPACITY, RADIUS, SPACE, TAP } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { listenKeys } from "../../ui/usePageKeys";
import { useTheme } from "../../ui/useTheme";
import { CardFaceView } from "./CardFaceView";
import { chooseFrom } from "./deckMenus";
import { checkResult, sessionProgress } from "./sessionText";
import { goBack } from "../../ui/navigation";

const DAY = 86_400_000;
/** Card, reveal button and ratings share one centred column on wide screens. */
const WIDE = 700;
const EMPTY: LearningSessionSnapshot = {
  card: null,
  preview: null,
  done: 0,
  remaining: 0,
  canUndo: false,
  waiting: null,
  goal: null,
  checkpoint: false,
  mode: "learn",
  forgotten: 0,
};
const noop = () => () => undefined;
/** Üben knows only "again" and "knew it". */
const PRACTICE_BUTTONS: readonly [label: string, rating: Rating][] = [
  ["Nochmal", 1],
  ["Gewusst", 3],
];
/** Abfragen asks one thing: still known, or forgotten (back to Lernen). */
const CHECK_BUTTONS: readonly [label: string, rating: Rating][] = [
  ["Vergessen", 1],
  ["Gewusst", 3],
];

/** When "Lernen" brings the card again after this rating; null when the rating makes it learnt (it comes only in a check). */
function nextIn(state: CardState, now: number): number | null {
  if (state.phase !== "review") return Math.max(60_000, state.dueAt - now);
  const days = reviewGapDays(state);
  return days === null ? null : days * DAY;
}

/** Under a rating button: the time until the card comes again, or "gelernt". */
const nextText = (state: CardState, now: number) => {
  const ms = nextIn(state, now);
  return ms === null ? "gelernt" : interval(ms);
};
const nextLabel = (state: CardState, now: number) => {
  const ms = nextIn(state, now);
  return ms === null ? "dann gelernt" : `wieder ${inInterval(ms)}`;
};

/**
 * Full screen: the card, tap to reveal, four ratings with the next interval under each, "gelernt" where the rating makes the card
 * learnt (Üben: Nochmal and Gewusst; Abfragen: Vergessen and Gewusst, and at the end how many went back to Lernen), undo, a
 * menu for the card on screen (Bearbeiten, Aussetzen, Bis morgen zurückstellen), progress "12 / 40" in cards (a card counts once
 * it is done for today, so Nochmal never moves the 40). When only learning steps longer than the 20 minutes a step may come
 * early are left, it says when they come back and goes on by itself. Reaching the daily goal stops at "Tagesziel erreicht."
 * with Weiter lernen and Für heute beenden.
 */
export function LearningSessionScreen() {
  const params = useLocalSearchParams<{ deck?: string; module?: string; practice?: string; check?: string; only?: string; chapter?: string }>();
  const { deck, module, practice, check, only, chapter } = params;
  const actions = useActions();
  const { clock } = useSnapshot();
  const { colors } = useTheme();
  const { regular, margin, pad } = useLayout();
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<LearningSession | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    let live = true;
    let opened: LearningSession | null = null;
    const scope: LearningScope = {
      ...(deck ? { deckId: deck } : {}),
      ...(module ? { limitKey: module } : {}),
      practice: practice === "1",
      check: check === "1",
      ...(only === "failed" || only === "leech" ? { only } : {}),
      ...(chapter ? { chapter } : {}),
    };
    void actions.startLearning(scope).then((s) => {
      opened = s;
      if (live) setSession(s);
      else s.close();
    });
    return () => {
      live = false;
      opened?.close();
    };
  }, [actions, deck, module, practice, check, only, chapter]);

  const snapshot = useSyncExternalStore(session?.subscribe ?? noop, session?.getSnapshot ?? (() => EMPTY));
  const cardId = snapshot.card?.cardId;
  useEffect(() => setRevealed(false), [cardId, snapshot.done]);
  // Which card's answer shows, for the keys (below), which compare it with the session's card as each key comes: a digit pressed
  // as the next card arrives finds another card, whose answer isn't shown, and rates nothing.
  const answerShown = useRef<{ card: string; done: number } | null>(null);
  const reveal = () => {
    answerShown.current = cardId ? { card: cardId, done: snapshot.done } : null;
    setRevealed(true);
  };
  // Back from the card sheet: the card may have changed.
  useFocusEffect(useCallback(() => void session?.refresh(), [session]));
  // Learning steps due later today: go on when the first one is due.
  const nextAt = snapshot.waiting?.nextAt;
  useEffect(() => {
    if (!session || nextAt === undefined) return;
    const id = setTimeout(() => void session.refresh(), Math.max(0, nextAt - clock.now()) + 500);
    return () => clearTimeout(id);
  }, [session, nextAt, clock]);

  // A rating in flight: a second tap (or key) before the next card arrives would rate that card, unseen, with the same button.
  const answering = useRef(false);
  const answer = useCallback((live: LearningSession, rating: Rating) => {
    answering.current = true;
    // The session measures the answer time from when the card was shown.
    void live.answer(rating, 0).finally(() => {
      answering.current = false;
    });
  }, []);
  const rate = (rating: Rating) => {
    // Only the card whose answer this screen shows: the session may have moved on since the buttons were drawn.
    if (!session || answering.current || !cardId || session.getSnapshot().card?.cardId !== cardId) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    answer(session, rating);
  };
  const cardMenu = () => {
    const card = snapshot.card;
    if (!session || !card) return;
    chooseFrom(undefined, [
      { label: "Bearbeiten", onPress: () => router.push({ pathname: "/karte", params: { deck: card.deckId, note: card.noteId } }) },
      { label: "Aussetzen", onPress: () => void session.setCard("suspend") },
      ...(snapshot.mode === "learn" ? [{ label: "Bis morgen zurückstellen", onPress: () => void session.setCard("bury") }] : []),
    ]);
  };
  const total = snapshot.done + snapshot.remaining;
  const now = clock.now();
  const goalReached = !!snapshot.goal && snapshot.goal.today >= snapshot.goal.goal;
  const buttons =
    snapshot.mode === "practice" ? PRACTICE_BUTTONS : snapshot.mode === "check" ? CHECK_BUTTONS : RATING_LABEL.map((label, i): [string, Rating] => [label, (i + 1) as Rating]);
  // The Windows app: Space shows the answer, 1 to 4 press the ratings (`ui/pageKeys.ts`), while the session is on top.
  const hasCard = snapshot.card !== null;
  const ratings = buttons.map(([, rating]) => rating).join();
  useFocusEffect(
    useCallback(() => {
      if (!desktopScreens() || !hasCard || !session) return undefined;
      const order = ratings.split(",").map(Number) as Rating[];
      return listenKeys((press, place) => {
        const live = session.getSnapshot();
        const shown = answerShown.current;
        const revealedNow = shown !== null && shown.card === live.card?.cardId && shown.done === live.done;
        const key = reviewKey(press, place, { revealed: revealedNow, buttons: order.length });
        if (!key) return false;
        const rating = key.kind === "rate" ? order[key.button] : undefined;
        if (key.kind === "reveal" && live.card) {
          answerShown.current = { card: live.card.cardId, done: live.done };
          setRevealed(true);
        } else if (rating !== undefined && !answering.current) {
          answerShown.current = null;
          answer(session, rating);
        }
        return true;
      });
    }, [hasCard, session, ratings, answer]),
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: headTop(insets.top, regular), paddingBottom: insets.bottom + SPACE.m, paddingHorizontal: margin }]}>
      <View style={styles.bar}>
        <Pressable onPress={() => goBack("/karteikarten")} accessibilityRole="button" accessibilityLabel="Schließen" style={styles.barButton}>
          <Icon name="xmark" size={ICON.bar} color={colors.accentText} />
        </Pressable>
        <View style={styles.progress}>
          <Txt variant="meta" tone="muted" tabular>
            {sessionProgress(snapshot.mode, snapshot.done, total)}
          </Txt>
          {snapshot.card ? (
            // The deck's whole name, on a second line if need be: never cut.
            <Txt variant="small" tone="muted" center>
              {joinParts(snapshot.card.moduleCode, snapshot.card.deckTitle)}
            </Txt>
          ) : null}
        </View>
        <Pressable onPress={() => session && void session.undo()} disabled={!snapshot.canUndo} accessibilityRole="button" accessibilityLabel="Rückgängig" style={[styles.barButton, { opacity: snapshot.canUndo ? 1 : DISABLED_OPACITY }]}>
          <Icon name="arrow.uturn.backward" size={ICON.bar} color={colors.accentText} />
        </Pressable>
        <Pressable onPress={cardMenu} disabled={!snapshot.card} accessibilityRole="button" accessibilityLabel="Karte" style={[styles.barButton, { opacity: snapshot.card ? 1 : DISABLED_OPACITY }]}>
          <Icon name="ellipsis.circle" size={ICON.bar} color={colors.accentText} />
        </Pressable>
      </View>
      {!session ? null : snapshot.card ? (
        <>
          <Pressable style={styles.cardArea} onPress={reveal} disabled={revealed} accessibilityRole="button" accessibilityLabel={revealed ? "Karte" : "Antwort zeigen"}>
            <ScrollView contentContainerStyle={styles.cardScroll}>
              <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.frame, padding: regular ? SPACE.xl : pad + SPACE.xs }, regular ? styles.wide : null]}>
                <CardFaceView face={snapshot.card.face} revealed={revealed} />
              </View>
            </ScrollView>
          </Pressable>
          {revealed ? (
            <View style={[styles.ratings, regular ? styles.ratingsWide : null]}>
              {buttons.map(([label, rating]) => {
                const state = snapshot.preview?.[rating - 1];
                const again = rating === 1;
                const main = rating === 3;
                return (
                  <Pressable
                    key={label}
                    onPress={() => rate(rating)}
                    accessibilityRole="button"
                    accessibilityLabel={state ? `${label}, ${nextLabel(state, now)}` : label}
                    style={({ pressed }) => [styles.rating, { backgroundColor: main ? colors.accent : colors.card, borderColor: main ? colors.accent : colors.borderStrong, opacity: pressed ? PRESSED_OPACITY : 1 }]}
                  >
                    {/* Four in a row on an iPhone: a large text size shrinks the word rather than cut it. */}
                    <Txt variant="rowTitle" tone={main ? "onAccent" : again ? "bad" : "text"} fit={0.6}>
                      {label}
                    </Txt>
                    {state ? (
                      <Txt variant="small" tone={main ? "onAccent" : "muted"} tabular fit={0.7}>
                        {nextText(state, now)}
                      </Txt>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Button label="Antwort zeigen" variant="main" wide onPress={reveal} style={[styles.reveal, regular ? styles.wide : null]} />
          )}
        </>
      ) : snapshot.checkpoint && snapshot.goal ? (
        <View style={styles.done}>
          <Icon name="flag.checkered" size={ICON.hero} color={colors.good} />
          <Txt variant="section" center>
            Tagesziel erreicht.
          </Txt>
          <Txt tone="muted" center>
            {`Heute ${count(snapshot.goal.today, "Karte", "Karten")} gelernt. Noch ${count(snapshot.remaining, "Karte", "Karten")} für heute; was offen bleibt, wartet bis morgen.`}
          </Txt>
          <View style={styles.choices}>
            <Button label="Weiter lernen" variant="recommended" wide onPress={() => void session.keepGoing()} />
            <Button label="Für heute beenden" wide onPress={() => goBack("/karteikarten")} />
          </View>
        </View>
      ) : snapshot.mode === "check" ? (
        <View style={styles.done}>
          <Icon name="checkmark.circle" size={ICON.hero} color={colors.good} />
          <Txt variant="section" center>
            {snapshot.done ? "Abfrage fertig." : "Gerade ist nichts abzufragen."}
          </Txt>
          <Txt tone="muted" center>
            {snapshot.done ? checkResult(snapshot.done, snapshot.forgotten) : "Gelernte Karten, die du heute noch nicht hattest, kommen hier dran."}
          </Txt>
          <Button label="Schließen" variant="recommended" onPress={() => goBack("/karteikarten")} />
        </View>
      ) : (
        <View style={styles.done}>
          <Icon name="checkmark.circle" size={ICON.hero} color={colors.good} />
          <Txt variant="section" center>
            {snapshot.waiting ? "Gleich geht es weiter." : snapshot.done ? "Für heute fertig." : "Gerade ist nichts fällig."}
          </Txt>
          {snapshot.waiting ? (
            <Txt tone="muted" center>{`Noch ${count(snapshot.waiting.count, "Karte", "Karten")} in ${interval(Math.max(60_000, snapshot.waiting.nextAt - now))}`}</Txt>
          ) : snapshot.done ? (
            <Txt tone="muted" center>
              {joinParts(`${count(snapshot.done, "Karte", "Karten")} gelernt`, goalReached ? "Tagesziel erreicht" : null)}
            </Txt>
          ) : null}
          <Button label="Schließen" variant="recommended" onPress={() => goBack("/karteikarten")} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: SPACE.m },
  bar: { flexDirection: "row", alignItems: "center" },
  barButton: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
  progress: { flex: 1, alignItems: "center" },
  cardArea: { flex: 1 },
  cardScroll: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: SPACE.l },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS.flashcard, minHeight: 220, justifyContent: "center", width: "100%" },
  ratings: { flexDirection: "row", gap: SPACE.s },
  ratingsWide: { alignSelf: "center", width: "100%", maxWidth: WIDE },
  wide: { alignSelf: "center", width: "100%", maxWidth: WIDE },
  rating: { flex: 1, minHeight: 60, borderRadius: RADIUS.control, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 2, paddingHorizontal: 4 },
  reveal: { minHeight: 60 },
  done: { flex: 1, alignItems: "center", justifyContent: "center", gap: SPACE.m },
  /** The two choices one width: an iPhone's column less a margin, never wider on an iPad. */
  choices: { alignSelf: "center", width: "100%", maxWidth: 320, gap: SPACE.s },
});
