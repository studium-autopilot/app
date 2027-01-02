import { usePathname } from "expo-router";
import { useEffect, useLayoutEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { endArrival, raiseArrival, useArrival } from "../../../runtime/arrival";
import { readLaunchArgs } from "../../../runtime/launchArgs";
import { holdBack, useArrivalHeld } from "../../../runtime/startGate";
import { shallowEqual, useSnapshotSelector } from "../../../state/store";
import { LOOKS } from "./ground/ending";
import { useFirstStart } from "./model/useFirstStart";
import { Start } from "./Start";

/** The new first start is the app's once all of it is there; until then a debug build shows it with `-saStart 1`. */
export function useNewStart(): boolean {
  const [on] = useState(() => readLaunchArgs().start === true);
  return on;
}

/**
 * The first start over the whole app. It stands over the navigator, not in a page of it: one drawing lives through the switch from
 * the first start to Heute, and comes down on it.
 */
export function StartStage() {
  const { ready, onboarded } = useSnapshotSelector((s) => ({ ready: s.ready, onboarded: s.onboarded }), shallowEqual);
  const confirming = useArrivalHeld();
  const asks = ready && (!onboarded || confirming);
  const [stands, setStands] = useState(asks);
  if (asks && !stands) setStands(true);
  useLayoutEffect(() => {
    // Data from another device sets the student up without them: then there is no arrival, only Heute.
    if (stands && !asks && !raiseArrival()) setStands(false);
  }, [stands, asks]);
  return stands ? <Asked onLanded={() => setStands(false)} /> : null;
}

function Asked({ onLanded }: { onLanded: () => void }) {
  const start = useFirstStart();
  const arrival = useArrival();
  // The one page of the navigator the first start opens lies under this: the Windows app's way to the student's other devices.
  const joining = usePathname() === "/verbinden";
  useEffect(() => {
    holdBack(["heute", "lists"]);
    return () => holdBack([]);
  }, []);
  return (
    <View style={[styles.stage, joining ? styles.aside : null]} accessibilityViewIsModal={!joining}>
      <Start
        start={start}
        arrival={arrival}
        onLanded={() => {
          endArrival(LOOKS);
          onLanded();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ stage: { ...StyleSheet.absoluteFill, zIndex: 10 }, aside: { display: "none" } });
