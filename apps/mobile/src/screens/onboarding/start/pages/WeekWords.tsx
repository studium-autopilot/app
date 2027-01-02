import { useState } from "react";
import type { TextStyle } from "react-native";
import { useAnimatedReaction } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Txt } from "../../../../ui";
import type { Travelled } from "./Opening";

/**
 * Which week one stands in. It alone is made anew as the road rolls: with this in the page's own state a push past eight weeks
 * made the whole page eight times, and the road stood still for it on its way back.
 */
export function WeekWords({ ahead, week: long, weeks, style }: Travelled & { style?: TextStyle | undefined }) {
  const [week, setWeek] = useState(0);
  useAnimatedReaction(
    () => Math.round(ahead.value / long),
    (now, last) => {
      if (now !== last && last !== null) scheduleOnRN(setWeek, now);
    },
  );
  return (
    <Txt variant="body" tabular style={style}>
      {weeks.get(week) ?? weeks.get(0) ?? ""}
    </Txt>
  );
}
