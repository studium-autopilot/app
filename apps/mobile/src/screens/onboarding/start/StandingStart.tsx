import { usePathname } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { endArrival, useArrival } from "../../../runtime/arrival";
import { holdBack } from "../../../runtime/startGate";
import { LOOKS } from "./ground/ending";
import { useFirstStart } from "./model/useFirstStart";
import { Start } from "./Start";

/** The first start itself. Only `StartStage` asks for it, and only when a student needs it: it brings Reanimated and Skia along. */
export default function StandingStart({ onLanded }: { onLanded: () => void }) {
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
