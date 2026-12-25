import { StyleSheet, View } from "react-native";
import { count as counted, mix, ON_FIELD, partAfter, plural, RADIUS, SPACE, Txt } from "../../../../ui";
import type { Registration } from "../dayTypes";
import { OpenBoxes, Press } from "../parts";
import { Serif } from "../Serif";
import { usePoster } from "./usePoster";

/** Exams still to register, pasted right under the poster like a strip over it: the days left, what is open, a box per exam. */
export function RegistrationStrip({ item, last }: { item: Registration; last: boolean }) {
  const { side, large, short } = usePoster();
  // Amber says it presses; a window that closes later, or without a published end, is only paper.
  const fill = item.warn ? ON_FIELD.amber : mix(ON_FIELD.amber, ON_FIELD.paper, 0.35);
  const { value, headline, below } = stripWords(item);
  return (
    <Press
      onPress={item.open}
      label={[item.what, item.left].filter(Boolean).join(", ")}
      style={[
        styles.strip,
        large ? styles.stacked : null,
        { backgroundColor: fill, paddingHorizontal: side },
        last ? styles.end : styles.between,
      ]}
    >
      <Serif size={value.length > 2 ? 34 : 48} leading={1.05} colour={ON_FIELD.print}>
        {value}
      </Serif>
      <View style={large ? null : styles.grow}>
        <Txt variant="rowTitle" style={{ color: ON_FIELD.print }}>
          {headline}
        </Txt>
        {below ? (
          <Txt variant="denseTitle" weight="regular" style={{ color: ON_FIELD.print }}>
            {below}
          </Txt>
        ) : null}
      </View>
      <OpenBoxes count={item.count} colour={ON_FIELD.print} size={short ? 14 : 18} />
    </Press>
  );
}

/** The days left as the number; the exams open where the window has no published end. */
export function stripWords({ days, count, what, left }: Registration) {
  // "noch 4 Tage" stands in the number; what follows it is how sure the date is.
  const guess =
    days === null ? null : partAfter(left, days === 0 ? "nur noch heute" : `noch ${counted(days, "Tag", "Tage")}`);
  const below = [what, guess].filter(Boolean).join(", ");
  if (days === null) return { value: String(count), headline: what.replace(/^\d+ /, ""), below: left };
  if (days === 0) return { value: "heute", headline: "Letzter Tag zum Anmelden", below };
  return { value: String(days), headline: `${plural(days, "Tag", "Tage")} zum Anmelden`, below };
}

const styles = StyleSheet.create({
  strip: { flexDirection: "row", alignItems: "center", gap: SPACE.l, paddingVertical: SPACE.m },
  stacked: { flexDirection: "column", alignItems: "flex-start", gap: SPACE.xs },
  grow: { flex: 1, minWidth: 0 },
  between: { borderBottomWidth: 1, borderColor: ON_FIELD.print },
  end: { borderBottomLeftRadius: RADIUS.overlay, borderBottomRightRadius: RADIUS.overlay },
});
