import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { openPageLink } from "../../../../runtime/navigation";
import { Icon, ICON, ON_FIELD, PRESSED_OPACITY, RADIUS, SPACE, TAP, textScale, Txt, TYPE } from "../../../../ui";
import { useFiveTabs } from "../../../shell/navShell";
import { todayHead } from "../../todayHead";
import type { Day } from "../dayTypes";
import { Serif } from "../Serif";
import { lineOn, paleOn } from "./onField";
import { usePoster } from "./usePoster";

const GREETING = 21;
const BUTTON = 36;

/** The page's head on the field, small: the poster under it is the headline. Search and round button as `TodayGreeting` has them. */
export function PlakatHead({
  day,
  name,
  semester,
  field,
}: {
  day: Day;
  name: string | undefined;
  semester: readonly string[];
  field: string;
}) {
  const { width } = usePoster();
  const { fontScale } = useWindowDimensions();
  const more = useFiveTabs() === "c";
  const grown = textScale("display", fontScale);
  const head = todayHead({
    date: day.today,
    minute: day.minute,
    ...(name ? { name } : {}),
    second: semester,
    width,
    aside: BUTTON + (more ? BUTTON + SPACE.s : 0),
    greetingSize: GREETING * grown,
    dateSize: TYPE.meta * textScale("meta", fontScale),
    secondSize: TYPE.small * textScale("small", fontScale),
  });
  const pale = paleOn(field);
  const under = head.beside === 0;
  const [first = "", ...rest] = head.greeting.split("\n");
  const size = head.greetingSize / grown;
  const date = (
    <View style={under ? null : styles.date}>
      <Txt variant="meta" weight="semibold" style={{ color: ON_FIELD.ink }}>
        {head.date}
      </Txt>
      {head.second ? (
        <Txt variant="small" style={{ color: pale }}>
          {head.second}
        </Txt>
      ) : null}
    </View>
  );
  return (
    <View>
      <View style={styles.row}>
        <View
          style={styles.grow}
          accessible
          accessibilityRole="header"
          accessibilityLabel={head.greeting.replace(/-\n/g, "-").replace(/\s+/g, " ")}
        >
          <Serif size={size} colour={ON_FIELD.ink} leading={1.3} wraps>
            {first}
          </Serif>
        </View>
        {under ? null : date}
        <Pressable
          onPress={() => openPageLink("/studium/suche")}
          accessibilityRole="button"
          accessibilityLabel="Suchen"
          hitSlop={SPACE.xs}
          style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
        >
          <Icon name="magnifyingglass" size={ICON.bar} color={ON_FIELD.ink} />
        </Pressable>
        {more ? (
          <Pressable
            onPress={() => openPageLink("/einstellungen")}
            accessibilityRole="button"
            accessibilityLabel="Campus und Einstellungen"
            hitSlop={SPACE.xs}
            style={({ pressed }) => [
              styles.button,
              styles.round,
              { borderColor: lineOn(field) },
              pressed ? styles.pressed : null,
            ]}
          >
            <Icon name="person" size={ICON.row} color={ON_FIELD.ink} />
          </Pressable>
        ) : null}
      </View>
      {rest.length ? (
        <View aria-hidden>
          <Serif size={size} colour={ON_FIELD.ink} leading={1.3} wraps>
            {rest.join("\n")}
          </Serif>
        </View>
      ) : null}
      {under ? date : null}
      {day.age ? (
        <Txt
          variant="meta"
          weight="semibold"
          tabular
          style={[styles.age, { color: day.age.warn ? ON_FIELD.amber : pale }]}
        >
          {day.age.text}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", minHeight: TAP },
  grow: { flex: 1, minWidth: 0 },
  date: { alignItems: "flex-end", marginRight: SPACE.xs },
  button: { width: BUTTON, height: BUTTON, alignItems: "center", justifyContent: "center" },
  round: { borderRadius: RADIUS.pill, borderWidth: 1, marginLeft: SPACE.s },
  pressed: { opacity: PRESSED_OPACITY },
  age: { marginTop: SPACE.xs },
});
