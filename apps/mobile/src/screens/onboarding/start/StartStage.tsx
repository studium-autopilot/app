import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { readLaunchArgs } from "../../../runtime/launchArgs";
import { useArrivalHeld } from "../../../runtime/startGate";
import { shallowEqual, useSnapshotSelector } from "../../../state/store";
import { useFirstStart } from "./model/useFirstStart";
import { Start } from "./Start";

/** The new first start is the app's once all of it is there; until then a debug build shows it with `-saStart 1`. */
export function useNewStart(): boolean {
  const [on] = useState(() => readLaunchArgs().start === true);
  return on;
}

/**
 * The first start over the whole app. It stands over the navigator, not in a page of it: one drawing lives through the switch from
 * the first start to Heute.
 */
export function StartStage() {
  const { ready, onboarded } = useSnapshotSelector((s) => ({ ready: s.ready, onboarded: s.onboarded }), shallowEqual);
  const confirming = useArrivalHeld();
  return ready && (!onboarded || confirming) ? <Asked /> : null;
}

function Asked() {
  const start = useFirstStart();
  return (
    <View style={styles.stage} accessibilityViewIsModal>
      <Start start={start} />
    </View>
  );
}

const styles = StyleSheet.create({ stage: { ...StyleSheet.absoluteFill, zIndex: 10 } });
