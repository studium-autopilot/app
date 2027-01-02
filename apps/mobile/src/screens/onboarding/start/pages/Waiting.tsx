import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Txt } from "../../../../ui";
import { headTop, SIDE, titleLine, titleSize, underTitle } from "../parts/place";
import { Show } from "../parts/Show";
import type { Frame } from "../world/shots";

/** What stands in the sky while the student has nothing to do: one thing at a time, and only once it is true. */
export interface Words {
  title: string;
  text: string | null;
}

/**
 * The words over the road while the university answers, and over the finished week. That something runs is seen on the road and by
 * the mark, which has flown to the town.
 */
export function Waiting({
  said,
  still,
  frame,
  onFoot,
}: {
  said: Words | null;
  still: boolean;
  frame: Frame;
  /** Where these words end on the screen. */
  onFoot: (y: number) => void;
}) {
  // The last words fade while the next ones come.
  const [now, setNow] = useState(said);
  const [before, setBefore] = useState<Words | null>(null);
  if (now?.title !== said?.title) {
    setBefore(now);
    setNow(said);
  } else if (now?.text !== said?.text) setNow(said);
  // On its side an iPad has little sky, and room beside: one line there, or the second stood on the town.
  const maxWidth = frame.width > frame.height ? 820 : 560;
  const size = { fontSize: titleSize(frame), lineHeight: titleLine(frame) };
  return (
    <View
      style={[styles.words, { top: headTop(frame), maxWidth }]}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
    >
      {[before, now].map((one) =>
        one && !(one === before && one.title === now?.title) ? (
          <View
            key={one.title}
            style={styles.one}
            onLayout={(event) => one === now && onFoot(headTop(frame) + event.nativeEvent.layout.height)}
          >
            <Show on={one === now} still={still} after={140}>
              <Txt variant="display" style={size}>
                {one.title}
              </Txt>
            </Show>
            {one.text ? (
              <Show key={one.text} on={one === now} still={still} after={one === now ? 220 : 0} style={styles.under}>
                <Txt variant="body" style={underTitle(frame)}>
                  {one.text}
                </Txt>
              </Show>
            ) : null}
          </View>
        ) : null,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { position: "absolute", left: SIDE, right: SIDE },
  one: { position: "absolute", left: 0, right: 0 },
  under: { marginTop: 4, maxWidth: 560 },
});
