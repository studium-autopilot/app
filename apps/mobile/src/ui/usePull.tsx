import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet } from "react-native";
import type { RefreshOutcome } from "../state/connections";
import { Icon } from "./Icon";
import { PULL_FAILED_TEXT, PULL_HOLD_MS, PULL_MARK, PULL_PHASE_MS, nextPullPhase, pullHolds, pullMarkCentre, type PullEvent, type PullPhase } from "./pullPhase";
import { useTheme } from "./useTheme";

/**
 * Pull to refresh's phases (`pullPhase.ts`): `start` is the control's `onRefresh`. `noted`: the page's refresh shows in the sync
 * note (ILIAS and Alma; not the Mensa's or the Postfach's own), so the spinner only answers the pull; it folds `PULL_HOLD_MS`
 * after the note is up (`noteUp`), never leaving the student with no sign at all.
 */
export function usePull(onRefresh?: () => Promise<RefreshOutcome>, noted = false, noteUp = false): { phase: PullPhase; start: () => void } {
  const [phase, setPhase] = useState<PullPhase>("idle");
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const send = (event: PullEvent) => live.current && setPhase((current) => nextPullPhase(current, event));
  // Whether the sync note showed this pull's refresh: one that waited for a run that threw, or joined one already ended, never
  // got a note, and its ending is the pull's to show (the cross).
  const seen = useRef(false);
  useEffect(() => {
    if (noted && noteUp && phase === "spinning") seen.current = true;
  }, [noted, noteUp, phase]);
  useEffect(() => {
    if (!pullHolds(phase, noted, noteUp)) return;
    const id = setTimeout(() => live.current && setPhase((current) => nextPullPhase(current, { kind: "held" })), PULL_HOLD_MS);
    return () => clearTimeout(id);
  }, [noted, noteUp, phase]);
  useEffect(() => {
    const ms = PULL_PHASE_MS[phase];
    if (ms === undefined) return;
    if (phase === "failed") AccessibilityInfo.announceForAccessibility(PULL_FAILED_TEXT);
    const id = setTimeout(() => live.current && setPhase((current) => nextPullPhase(current, { kind: "elapsed" })), ms);
    return () => clearTimeout(id);
  }, [phase]);
  return {
    phase,
    start: () => {
      if (!onRefresh) return;
      seen.current = false;
      send({ kind: "pulled" });
      onRefresh().then(
        (outcome) => send({ kind: "ended", outcome, noted: noted && seen.current }),
        () => send({ kind: "ended", outcome: "threw", noted: noted && seen.current }),
      );
    },
  };
}

/**
 * The red cross in the spinner's place, a child of the page's content container (`contentTop`: its offset, as `Screen` lays it
 * out): it moves with the page as the spinner does. The colour of errors (`bad`, 3:1 and more on the page in every look) on a
 * shape that says it without the colour; VoiceOver hears `PULL_FAILED_TEXT` instead.
 */
export function PullFailedMark({ contentTop }: { contentTop: number }) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // The spinner turns into the cross: a short fade in place, also under Reduce Motion.
    Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
  }, [opacity]);
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mark, { top: pullMarkCentre(contentTop) - PULL_MARK / 2, opacity }]}
    >
      <Icon name="xmark" size={PULL_MARK} color={colors.bad} weight="semibold" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mark: { position: "absolute", left: 0, right: 0, alignItems: "center" },
});
