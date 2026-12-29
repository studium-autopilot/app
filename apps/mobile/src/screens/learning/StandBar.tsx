import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";
import { CellStrip, RADIUS, TAP, useTheme } from "../../ui";
import { planColours } from "./planColours";
import { dragged, moved, tapped, type StandTouch } from "./standDrag";

const STRIP = 28;
const HANDLE = { width: 10, height: 40 } as const;

/**
 * A module's chapters as the bar the student fills: the strip Lernplan shows from then on (`ModuleBars`), with a handle at the last
 * chapter understood. Tap a chapter or drag the handle (`standDrag`); VoiceOver and TalkBack step it as a slider.
 */
export function StandBar({
  label,
  value,
  shares,
  stand,
  onChange,
}: {
  label: string;
  /** What the bar says now, for VoiceOver: the line under it. */
  value: string;
  shares: readonly number[];
  stand: number;
  onChange: (stand: number) => void;
}) {
  const { colors, look } = useTheme();
  const colours = planColours(look);
  const [width, setWidth] = useState(0);
  const touch = useRef<(StandTouch & { pageX: number; pageY: number }) | null>(null);
  const chapters = shares.length;
  const gap = chapters > 24 ? 2 : 3;
  const set = (next: number) => {
    if (next === stand) return;
    void Haptics.selectionAsync();
    onChange(next);
  };
  // The finger's place on the bar from how far it went on the page: `locationX` jumps when it leaves the bar.
  const at = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => ({
    x: (touch.current?.x ?? 0) + pageX - (touch.current?.pageX ?? 0),
    y: (touch.current?.y ?? 0) + pageY - (touch.current?.pageY ?? 0),
  });
  const edge = (stand / chapters) * (width + gap) - gap / 2;
  return (
    <View
      style={styles.bar}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: chapters, now: stand, text: value }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) =>
        set(Math.max(0, Math.min(chapters, stand + (e.nativeEvent.actionName === "increment" ? 1 : -1))))
      }
      onStartShouldSetResponder={() => true}
      onResponderGrant={({ nativeEvent: { locationX, locationY, pageX, pageY } }) => {
        touch.current = { x: locationX, y: locationY, pageX, pageY, along: null };
      }}
      onResponderMove={(e) => {
        if (!touch.current || !width) return;
        const { x, y } = at(e);
        touch.current = { ...touch.current, ...moved(touch.current, x, y) };
        if (touch.current.along) set(dragged(x, width, chapters));
      }}
      onResponderRelease={() => {
        if (touch.current?.along === null && width) set(tapped(touch.current.x, width, chapters, stand));
        touch.current = null;
      }}
      // The page may scroll with a finger that went down on a bar, not with one that drags its handle.
      onResponderTerminationRequest={() => !touch.current?.along}
      onResponderTerminate={() => {
        touch.current = null;
      }}
    >
      <View pointerEvents="none">
        <CellStrip
          height={STRIP}
          gap={gap}
          cells={shares.map((share, i) =>
            share >= 1
              ? { key: String(i), fill: colours.understood }
              : { key: String(i), fill: colours.understood, share, edge: colours.open },
          )}
        />
        {width ? (
          <View
            style={[
              styles.handle,
              {
                left: Math.max(0, Math.min(width - HANDLE.width, edge - HANDLE.width / 2)),
                backgroundColor: colors.text,
                borderColor: colors.card,
              },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: TAP, justifyContent: "center" },
  handle: {
    position: "absolute",
    top: (STRIP - HANDLE.height) / 2,
    ...HANDLE,
    borderRadius: RADIUS.pill,
    // The card's colour around it parts the handle from the cells it lies over.
    borderWidth: 2,
  },
});
