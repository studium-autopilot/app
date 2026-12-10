import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet } from "react-native";
import type { RefreshOutcome } from "../state/connections";
import { Icon } from "./Icon";
import { PULL_FAILED_TEXT, PULL_MARK, PULL_PHASE_MS, nextPullPhase, pullMarkCentre, type PullEvent, type PullPhase } from "./pullPhase";
import { useTheme } from "./useTheme";

/**
 * Pull to refresh's phases (`pullPhase.ts`): `start` is the control's `onRefresh`. `connected`: the refresh the page pulls has
 * reached ILIAS or Alma (always false for a page whose refresh can't tell, the Mensa and the Postfach).
 */
export function usePull(onRefresh?: () => Promise<RefreshOutcome>, connected = false): { phase: PullPhase; start: () => void } {
  const [phase, setPhase] = useState<PullPhase>("idle");
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const send = (event: PullEvent) => live.current && setPhase((current) => nextPullPhase(current, event));
  // Also when the pull joined a refresh that had reached them already: the spinner folds at once, the note is up.
  useEffect(() => {
    if (connected && phase === "spinning") setPhase((current) => nextPullPhase(current, { kind: "connected" }));
  }, [connected, phase]);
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
      send({ kind: "pulled" });
      onRefresh().then(
        (outcome) => send({ kind: "ended", outcome }),
        () => send({ kind: "ended", outcome: "threw" }),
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
