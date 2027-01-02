import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";

/** Smaller than this share of its size a formula is hard to read: it keeps the share and scrolls. */
const SMALLEST = 0.6;

/**
 * The share of its size at which content `full` wide fits into `room`; 1 while one of them isn't measured yet. Rounded down, so that no
 * rounding of the letters' sizes leaves it a point too wide.
 */
export const shareToFit = (room: number, full: number) =>
  room > 0 && full > room ? Math.max(SMALLEST, Math.floor((room / full) * 100) / 100) : 1;

/**
 * A line of its own for what is too wide to stand on one and has no place to break, such as a table of equations: drawn smaller until
 * it fits. Scrolled at its full size it would look whole where it is cut off ("a² + 2ab +"). The widths are measured, since a
 * formula's own are estimates. They belong to one content at one size: give it a `key` of both.
 */
export function ShrinkToFit({ center, children }: { center?: boolean; children: (share: number) => ReactNode }) {
  const [room, setRoom] = useState(0);
  const [full, setFull] = useState(0);
  const share = shareToFit(room, full);
  return (
    <ScrollView
      horizontal
      alwaysBounceHorizontal={false}
      // Android shows its bar only while a finger scrolls, and nothing else says that the line goes on.
      persistentScrollbar={share === SMALLEST}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
      onContentSizeChange={(width) => {
        if (share === 1) setFull(width);
      }}
      style={styles.line}
      contentContainerStyle={[styles.content, center ? styles.centre : null]}
    >
      {children(share)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // All of the line, whatever is in it: its width is what the content is measured against.
  line: { width: "100%", flexGrow: 0 },
  content: { flexGrow: 1 },
  centre: { justifyContent: "center" },
});
