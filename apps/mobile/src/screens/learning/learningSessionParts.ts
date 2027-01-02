/** Rating labels, next-review formatting, and layout styles for LearningSessionScreen. */
import { StyleSheet } from "react-native";
import { reviewGapDays, type CardState, type Rating } from "@studium-autopilot/core";
import { inInterval, interval } from "../../ui/text";
import { RADIUS, SPACE, TAP } from "../../ui/tokens";
import type { LearningSessionSnapshot } from "../../state/learning";

const DAY = 86_400_000;
/** Card, reveal button and ratings share one centred column on wide screens. */
export const WIDE = 700;
export const EMPTY: LearningSessionSnapshot = {
  showing: 0,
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
  more: null,
  summary: { answers: 0, correct: 0, timeMs: 0, learnt: 0 },
};
export const noop = () => () => undefined;
/** Üben knows only "again" and "knew it". */
export const PRACTICE_BUTTONS: readonly [label: string, rating: Rating][] = [
  ["Nochmal", 1],
  ["Gewusst", 3],
];
/** Abfragen asks one thing: still known, or forgotten (back to Lernen). */
export const CHECK_BUTTONS: readonly [label: string, rating: Rating][] = [
  ["Vergessen", 1],
  ["Gewusst", 3],
];

/** When "Lernen" brings the card again after this rating; null when the rating makes it learnt (it comes only in a check). */
export function nextIn(state: CardState, now: number): number | null {
  if (state.phase !== "review") return Math.max(60_000, state.dueAt - now);
  const days = reviewGapDays(state);
  return days === null ? null : days * DAY;
}

/** Under a rating button: the time until the card comes again, or "gelernt". */
export const nextText = (state: CardState, now: number) => {
  const ms = nextIn(state, now);
  return ms === null ? "gelernt" : interval(ms);
};
export const nextLabel = (state: CardState, now: number) => {
  const ms = nextIn(state, now);
  return ms === null ? "dann gelernt" : `wieder ${inInterval(ms)}`;
};

/**
 * Full screen: the card, tap to reveal, four ratings with the next interval under each, "gelernt" where the rating makes the card
 * learnt (Üben: Nochmal and Gewusst; Abfragen: Vergessen and Gewusst, and at the end how many went back to Lernen), undo, a menu
 * for the card on screen (Bearbeiten, Aussetzen, Bis morgen zurückstellen), progress "12 / 40" in cards (a card counts once it is
 * done for today, so Nochmal never moves the 40). Undo takes back ratings, Aussetzen and Zurückstellen in turn. When only learning
 * steps longer than the 20 minutes a step may come early are left, it says when they come back and goes on by itself. Reaching the
 * daily goal stops at "Tagesziel erreicht." with Weiter lernen and Für heute beenden.
 */
export const learningSessionStyles = StyleSheet.create({
  screen: { flex: 1, gap: SPACE.m },
  bar: { flexDirection: "row", alignItems: "center" },
  barButton: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center" },
  progress: { flex: 1, alignItems: "center" },
  cardArea: { flex: 1 },
  cardScroll: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: SPACE.l },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.flashcard,
    minHeight: 220,
    justifyContent: "center",
    width: "100%",
  },
  ratings: { flexDirection: "row", gap: SPACE.s },
  ratingsWide: { alignSelf: "center", width: "100%", maxWidth: WIDE },
  wide: { alignSelf: "center", width: "100%", maxWidth: WIDE },
  rating: {
    flex: 1,
    minHeight: 60,
    borderRadius: RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 4,
  },
  reveal: { minHeight: 60 },
  done: { flex: 1, alignItems: "center", justifyContent: "center", gap: SPACE.m },
  /** The two choices one width: an iPhone's column less a margin, never wider on an iPad. */
  choices: { alignSelf: "center", width: "100%", maxWidth: 320, gap: SPACE.s },
});
