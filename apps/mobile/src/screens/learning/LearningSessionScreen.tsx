import { LearningSessionDone } from "./LearningSessionDone";
import { type Rating } from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { desktopScreens } from "../../native/desktopPlatform";
import type { LearningScope, LearningSession } from "../../state/learning";
import { useActions, useSnapshotSelector } from "../../state/store";
import { reviewKey } from "../../runtime/pageKeys";
import { listenKeys } from "../../runtime/usePageKeys";
import {
  Button,
  DISABLED_OPACITY,
  headTop,
  Icon,
  ICON,
  joinParts,
  PRESSED_OPACITY,
  RATING_LABEL,
  SPACE,
  Txt,
  useLayout,
  useTheme,
} from "../../ui";
import { CardFaceView, faceText } from "./CardFaceView";
import { useNow } from "../model/useNow";
import { chooseFrom } from "./deckMenus";
import { sessionProgress } from "./sessionText";
import { goBack } from "../../runtime/navigation";

import {
  CHECK_BUTTONS,
  EMPTY,
  learningSessionStyles as styles,
  nextLabel,
  nextText,
  noop,
  PRACTICE_BUTTONS,
} from "./learningSessionParts";

export function LearningSessionScreen() {
  const params = useLocalSearchParams<{
    deck?: string;
    module?: string;
    practice?: string;
    check?: string;
    only?: string;
    chapter?: string;
  }>();
  const { deck, module, practice, check, only, chapter } = params;
  const actions = useActions();
  const clock = useSnapshotSelector((s) => s.clock);
  const { colors } = useTheme();
  const { regular, margin, pad } = useLayout();
  const insets = useSafeAreaInsets();
  const [session, setSession] = useState<LearningSession | null>(null);
  // The showing whose answer is open (`LearningSessionSnapshot.showing`): a new one starts closed with its first frame, also when
  // the same card comes straight back, where neither its id nor the count of done cards changes.
  const [open, setOpen] = useState<number | null>(null);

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
    void actions.learning.startLearning(scope).then((s) => {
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
  const { showing } = snapshot;
  const revealed = open === showing;
  // The same for the keys (below), which compare it with the session's showing as each key comes: a digit pressed as the next card
  // arrives finds another showing, whose answer isn't open, and rates nothing.
  const answerShown = useRef<number | null>(null);
  const reveal = () => {
    answerShown.current = showing;
    setOpen(showing);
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
    if (!session || answering.current || session.getSnapshot().showing !== showing) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    answer(session, rating);
  };
  const cardMenu = () => {
    const card = snapshot.card;
    if (!session || !card) return;
    chooseFrom(undefined, [
      {
        label: "Bearbeiten",
        onPress: () => router.push({ pathname: "/karte", params: { deck: card.deckId, note: card.noteId } }),
      },
      { label: "Aussetzen", onPress: () => void session.setCard("suspend") },
      ...(snapshot.mode === "learn"
        ? [{ label: "Bis morgen zurückstellen", onPress: () => void session.setCard("bury") }]
        : []),
    ]);
  };
  const total = snapshot.done + snapshot.remaining;
  // Once a minute, so "Nächste Karte in 8 Min." counts down while it waits.
  const { ms: now } = useNow();
  const goalReached = !!snapshot.goal && snapshot.goal.today >= snapshot.goal.goal;
  const buttons =
    snapshot.mode === "practice"
      ? PRACTICE_BUTTONS
      : snapshot.mode === "check"
        ? CHECK_BUTTONS
        : RATING_LABEL.map((label, i): [string, Rating] => [label, (i + 1) as Rating]);
  // The Windows app: Space shows the answer, 1 to 4 press the ratings (`ui/pageKeys.ts`), while the session is on top.
  const hasCard = snapshot.card !== null;
  const ratings = buttons.map(([, rating]) => rating).join();
  useFocusEffect(
    useCallback(() => {
      if (!desktopScreens() || !hasCard || !session) return undefined;
      const order = ratings.split(",").map(Number) as Rating[];
      return listenKeys((press, place) => {
        const live = session.getSnapshot();
        const revealedNow = answerShown.current === live.showing;
        const key = reviewKey(press, place, { revealed: revealedNow, buttons: order.length });
        if (!key) return false;
        const rating = key.kind === "rate" ? order[key.button] : undefined;
        if (key.kind === "reveal" && live.card) {
          answerShown.current = live.showing;
          setOpen(live.showing);
        } else if (rating !== undefined && !answering.current) {
          answerShown.current = null;
          answer(session, rating);
        }
        return true;
      });
    }, [hasCard, session, ratings, answer]),
  );

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.bg,
          paddingTop: headTop(insets.top, regular),
          paddingBottom: insets.bottom + SPACE.m,
          paddingHorizontal: margin,
        },
      ]}
    >
      <View style={styles.bar}>
        <Pressable
          onPress={() => goBack("/karteikarten")}
          accessibilityRole="button"
          accessibilityLabel="Schließen"
          style={styles.barButton}
        >
          <Icon name="xmark" size={ICON.bar} color={colors.accentText} />
        </Pressable>
        <View style={styles.progress}>
          <Txt variant="meta" tone="muted" tabular>
            {sessionProgress(snapshot.mode, snapshot.done, total)}
          </Txt>
          {snapshot.card ? (
            // The deck's whole name and the card's chapter, on more lines if need be: never cut. A question often only makes sense
            // under its heading.
            <Txt variant="small" tone="muted" center>
              {joinParts(snapshot.card.moduleCode, snapshot.card.deckTitle, snapshot.card.chapter)}
            </Txt>
          ) : null}
        </View>
        <Pressable
          onPress={() => session && void session.undo()}
          disabled={!snapshot.canUndo}
          accessibilityRole="button"
          accessibilityLabel="Rückgängig"
          style={[styles.barButton, { opacity: snapshot.canUndo ? 1 : DISABLED_OPACITY }]}
        >
          <Icon name="arrow.uturn.backward" size={ICON.bar} color={colors.accentText} />
        </Pressable>
        <Pressable
          onPress={cardMenu}
          disabled={!snapshot.card}
          accessibilityRole="button"
          accessibilityLabel="Karte"
          style={[styles.barButton, { opacity: snapshot.card ? 1 : DISABLED_OPACITY }]}
        >
          <Icon name="ellipsis.circle" size={ICON.bar} color={colors.accentText} />
        </Pressable>
      </View>
      {!session ? null : snapshot.card ? (
        <>
          <Pressable
            style={styles.cardArea}
            onPress={reveal}
            disabled={revealed}
            accessibilityRole="button"
            // One element for a screen reader, so it says the card itself; what a tap does is the hint.
            accessibilityLabel={faceText(snapshot.card.face, revealed)}
            accessibilityHint={revealed ? undefined : "Zeigt die Antwort"}
            accessibilityLiveRegion="polite"
          >
            {/* Keyed by the showing: a long card scrolled down left the next one scrolled too. */}
            <ScrollView key={showing} contentContainerStyle={styles.cardScroll}>
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.frame,
                    padding: regular ? SPACE.xl : pad + SPACE.xs,
                  },
                  regular ? styles.wide : null,
                ]}
              >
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
                    style={({ pressed }) => [
                      styles.rating,
                      {
                        backgroundColor: main ? colors.accent : colors.card,
                        borderColor: main ? colors.accent : colors.borderStrong,
                        opacity: pressed ? PRESSED_OPACITY : 1,
                      },
                    ]}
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
            <Button
              label="Antwort zeigen"
              variant="main"
              wide
              onPress={reveal}
              style={[styles.reveal, regular ? styles.wide : null]}
            />
          )}
        </>
      ) : (
        <LearningSessionDone
          snapshot={snapshot}
          now={now}
          goalReached={goalReached}
          scope={deck ? "deck" : module ? "module" : "all"}
          onKeepGoing={() => void session.keepGoing()}
          onGoOn={() => void session.goOn()}
          onClose={() => goBack("/karteikarten")}
        />
      )}
    </View>
  );
}
