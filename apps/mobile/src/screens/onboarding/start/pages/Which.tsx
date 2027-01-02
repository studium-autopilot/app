import { StyleSheet, View } from "react-native";
import { SPACE, Txt } from "../../../../ui";
import type { Enrolled } from "../model/reading";
import { Key } from "../parts/Key";
import { barPlace, headTop, SIDE, titleLine, titleSize, underTitle } from "../parts/place";
import { Show } from "../parts/Show";
import type { Frame } from "../world/shots";

export interface WhichProps {
  on: boolean;
  still: boolean;
  frame: Frame;
  between: readonly Enrolled[];
  onPick: (one: Enrolled) => void;
}

/** Alma knows more than one programme: which of them Heute shows is asked, never guessed. */
export function Which({ on, still, frame, between, onPick }: WhichProps) {
  const bar = barPlace(frame);
  return (
    <>
      <Show on={on} still={still} style={[styles.words, { top: headTop(frame) }]}>
        <Txt variant="display" style={{ fontSize: titleSize(frame), lineHeight: titleLine(frame) }}>
          Welcher Studiengang?
        </Txt>
        <Txt variant="body" style={underTitle(frame)}>
          {`In Alma stehen ${between.length === 2 ? "zwei" : "mehrere"} Studiengänge.`}
        </Txt>
      </Show>
      <Show
        on={on}
        still={still}
        order={2}
        style={[styles.keys, { left: bar.left, width: bar.width, bottom: bar.bottom - 5 }]}
      >
        <View style={styles.all}>
          {between.map((one) => (
            <Key key={one.programme} tone="plain" label={one.name} onPress={() => onPick(one)} />
          ))}
        </View>
      </Show>
    </>
  );
}

const styles = StyleSheet.create({
  words: { position: "absolute", left: SIDE, right: SIDE, maxWidth: 560 },
  keys: { position: "absolute" },
  all: { gap: SPACE.s },
});
