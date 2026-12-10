import { StyleSheet, View } from "react-native";
import { hatchBackground } from "./hatchBackground";

/**
 * Diagonal stripes over the whole of its parent, clipped to it (a break in a chart, in a strip of weeks or in a month): lines 1 pt
 * wide, `step` apart, drawn as the view's repeated background (`hatchBackground`). A fill a step off the card stays under 1.2:1 in
 * both palettes; stripes in `borderStrong` read as a band by their texture.
 */
export function Hatch({ colour, step = 6 }: { colour: string; step?: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, hatchBackground(colour, step)]} />;
}
