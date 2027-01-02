import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedScrollHandler } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import { Txt } from "../../../../ui";
import { barPlace, SIDE } from "../parts/place";
import { Show } from "../parts/Show";
import { hold, letGo } from "../world/listing";
import type { NameRow } from "../world/names";
import type { Frame } from "../world/shots";
import type { World } from "../world/useWorld";
import type { ListInput } from "./scene";
import type { Names, RowPlace } from "./useNames";

/** The scroll view begins a little over the first row, where the haze ends. */
const OVER = 16;
/** The degrees' bar and some air over it: the last row stands free of them. */
const BAR = 70;
const ACTIVATE = [{ name: "activate" }];

export interface NamesPageProps {
  still: boolean;
  frame: Frame;
  world: World;
  names: Names;
  list: ListInput;
}

/**
 * The finger's side of a list on the ground: the system's own scrolling, whose way the ground follows, and the rows as VoiceOver
 * and a keyboard need them. What one sees is the ground under it.
 */
export function NamesPage({ still, frame, world, names, list }: NamesPageProps) {
  const { page, note, onChoose } = list;
  const { on, scale } = names;
  const scroller = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const [rows, setRows] = useState<readonly RowPlace[]>([]);
  const foot = frame.height - barPlace(frame).bottom - BAR;
  const top = frame.names - OVER;
  const { roll } = world;
  const onScroll = useAnimatedScrollHandler((event) => {
    roll.value = event.contentOffset.y / scale;
  });
  const latest = useRef(names);
  useEffect(() => {
    latest.current = names;
  });
  const look = (rolled: number) => setRows(latest.current.seen(rolled, frame.height - 20));
  useEffect(() => {
    if (!on) return;
    scroller.current?.scrollTo({ y: 0, animated: false });
    const id = setTimeout(() => look(0), 60);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, page, frame]);
  if (!on) return null;
  const choose = (row: NameRow) => {
    Keyboard.dismiss();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onChoose(row.key, names.choose(row, roll.value));
  };
  const at = (event: { nativeEvent: { pageX: number; pageY: number } }) =>
    names.rowAt(event.nativeEvent.pageX, event.nativeEvent.pageY, roll.value);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.ScrollView
        ref={scroller}
        style={[styles.list, { top }]}
        contentContainerStyle={{ height: frame.height - top + names.travel(foot) }}
        onScroll={onScroll}
        scrollEventThrottle={1}
        onMomentumScrollEnd={(event) => look(event.nativeEvent.contentOffset.y / scale)}
        onScrollEndDrag={(event) => look(event.nativeEvent.contentOffset.y / scale)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        importantForAccessibility="no"
      >
        <Pressable
          accessible={false}
          style={styles.touch}
          unstable_pressDelay={30}
          onPressIn={(event) => {
            const row = at(event);
            if (!row) return;
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            scheduleOnUI(hold, world, { on: "row", at: row.rank, column: 0 });
          }}
          onPressOut={() => scheduleOnUI(letGo, world)}
          onPress={(event) => {
            const row = at(event);
            if (row) choose(row);
          }}
        />
      </Animated.ScrollView>
      {rows.map((row) => (
        <View
          key={row.key}
          pointerEvents="none"
          accessible
          accessibilityRole="button"
          accessibilityLabel={row.title}
          // TalkBack asks the row itself, which no finger touches.
          accessibilityActions={ACTIVATE}
          onAccessibilityAction={() => choose(row.row)}
          style={[styles.row, { left: row.x, top: row.y, width: row.width, height: row.height }]}
        />
      ))}
      <Show on={note !== null} still={still} style={[styles.note, { top: Math.min(names.end() + 18, foot - 90) }]}>
        <Txt variant="body" tone="muted">
          {note ?? ""}
        </Txt>
      </Show>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { position: "absolute", left: 0, right: 0, bottom: 0 },
  touch: { flex: 1 },
  row: { position: "absolute" },
  note: { position: "absolute", left: SIDE, right: SIDE, maxWidth: 560 },
});
