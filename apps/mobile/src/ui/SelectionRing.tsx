import { StyleSheet, View } from "react-native";
import { useTheme } from "./useTheme";

/** As wide as a deadline chip's frame: a line that reads as a mark, not a hairline. */
const WIDTH = 1.5;

/**
 * The ring round a chosen segment or chip, where the colour set draws one (`theme.selectionRing`; nothing in the app's own set).
 * It lies over the control's edge, `over` being the control's own border width, so choosing never changes a control's size or
 * moves its label (design.md: switching never moves the control).
 */
export function SelectionRing({ radius, over = 0 }: { radius: number; over?: number }) {
  const { selectionRing } = useTheme();
  if (!selectionRing) return null;
  return <View pointerEvents="none" style={[styles.ring, { top: -over, right: -over, bottom: -over, left: -over, borderRadius: radius, borderColor: selectionRing }]} />;
}

const styles = StyleSheet.create({
  ring: { position: "absolute", borderWidth: WIDTH },
});
