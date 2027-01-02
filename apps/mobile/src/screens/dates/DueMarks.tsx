import { StyleSheet, View } from "react-native";
import { KindDot } from "../../ui";
import type { CalendarDate } from "./calendarDates";

/** A phone's day with something due: one ring per deadline, three at most, as its month draws them. */
export function DueMarks({ dates }: { dates: readonly CalendarDate[] }) {
  return (
    <View style={styles.marks}>
      {dates.slice(0, 3).map((date) => (
        <KindDot key={date.id} kind="deadline" />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ marks: { flexDirection: "row", gap: 2 } });
