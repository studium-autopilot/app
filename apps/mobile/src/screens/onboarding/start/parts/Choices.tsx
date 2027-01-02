import { ScrollView, StyleSheet } from "react-native";
import { SPACE, Txt } from "../../../../ui";
import type { Frame } from "../world/shots";
import { Key } from "./Key";
import { SIDE } from "./place";
import { Show } from "./Show";

/** As wide as the keys run before the next ones begin a new line. */
const WIDEST = 640;

export interface Choice {
  key: string;
  label: string;
}

/** A question with a few answers, as small keys beside each other. */
export function Choices({
  on,
  still,
  frame,
  question,
  choices,
  chosen,
  onChoose,
}: {
  on: boolean;
  still: boolean;
  frame: Frame;
  question: string;
  choices: readonly Choice[];
  chosen: string | null;
  onChoose: (key: string) => void;
}) {
  const room = frame.large ? styles.swiped : { width: Math.min(frame.width, WIDEST + 2 * SIDE) };
  return (
    <Show on={on} still={still} after={300} style={styles.page}>
      <Txt variant="body">{question}</Txt>
      {/* At the text sizes for low vision one row to swipe: under each other they would go behind the button. */}
      <ScrollView
        horizontal
        scrollEnabled={frame.large}
        showsHorizontalScrollIndicator={false}
        style={styles.row}
        contentContainerStyle={[styles.keys, room]}
        accessibilityRole="radiogroup"
        accessibilityLabel={question}
      >
        {choices.map(({ key, label }) => (
          <Key
            key={key}
            small
            tone="plain"
            role="radio"
            height={36}
            label={label}
            chosen={key === chosen}
            onPress={() => onChoose(key)}
          />
        ))}
      </ScrollView>
    </Show>
  );
}

const styles = StyleSheet.create({
  page: { gap: SPACE.s, marginTop: 14 },
  row: { flexGrow: 0, marginHorizontal: -SIDE, overflow: "visible" },
  keys: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s, paddingHorizontal: SIDE, paddingBottom: 6 },
  swiped: { flexWrap: "nowrap" },
});
