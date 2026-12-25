import { StyleSheet, useWindowDimensions, View } from "react-native";
import { SPACE, TAP, textScale, Txt, useTheme } from "../../../../ui";
import type { Day } from "../dayTypes";
import { Press } from "../parts";
import { Serif, serifFit } from "../Serif";
import { counted, dated, type Loose } from "./loose";

/** The least a dated thing and a number need side by side, at the default text size. */
const DATED = 150;
const COUNTED = 82;

/** What lies on the board's ledge, all in one form: the two dates, then the day's numbers. */
export function Ledge({ day, width }: { day: Day; width: number }) {
  const { fontScale } = useWindowDimensions();
  const scale = textScale("meta", fontScale);
  const across = (count: number, least: number) => {
    const fit = Math.max(1, Math.min(count, Math.floor(width / (least * scale))));
    // Three over one would leave a hole: two and two.
    const columns = count === 4 && fit === 3 ? 2 : fit;
    return Math.floor((width - (columns - 1) * SPACE.m) / columns);
  };
  const dates = dated(day);
  const numbers = counted(day);
  // A date alone has the whole line: what it is stands beside it, until the text is too large for two columns.
  const alone = dates.length === 1 && scale <= 1.2;
  return (
    <View style={styles.ledge}>
      <View style={styles.things}>
        {dates.map((item) => (
          <Thing key={item.key} item={item} width={across(dates.length, DATED)} size={25} beside={alone} strong />
        ))}
      </View>
      {numbers.length ? (
        <View style={styles.things}>
          {numbers.map((item) => (
            <Thing key={item.key} item={item} width={across(numbers.length, COUNTED)} size={22} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Thing({
  item,
  width,
  size,
  beside,
  strong,
}: {
  item: Loose;
  width: number;
  size: number;
  beside?: boolean;
  strong?: boolean;
}) {
  const { colors } = useTheme();
  const display = textScale("display", useWindowDimensions().fontScale);
  // Words in a number's place stay under the numbers' size.
  const wanted = item.tone === "muted" ? 18 : size;
  return (
    <Press onPress={item.open} label={item.spoken} style={[styles.thing, { width }, beside ? styles.beside : null]}>
      <View style={styles.value}>
        <Serif size={serifFit(item.value, wanted, width, display)} colour={colors[item.tone]} leading={1.2}>
          {item.value}
        </Serif>
        {item.unit ? (
          <Txt variant="small" weight="semibold">
            {item.unit}
          </Txt>
        ) : null}
      </View>
      <View style={beside ? styles.what : null}>
        <Txt variant="meta" weight={strong ? "semibold" : "regular"}>
          {item.label}
        </Txt>
        {item.sub ? (
          <Txt variant="small" tone="muted">
            {item.sub}
          </Txt>
        ) : null}
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  ledge: { gap: SPACE.m, paddingTop: SPACE.s },
  things: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.m },
  thing: { minHeight: TAP },
  beside: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  what: { flex: 1, minWidth: 0 },
  value: { flexDirection: "row", alignItems: "baseline", gap: 4 },
});
