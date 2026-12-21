import { StyleSheet, View } from "react-native";
import { RADIUS } from "../tokens/radius";

/** The legend's shape: a rounded box with the 3 pt edge, as the week grid draws a lecture. */
export function Swatch({ color, size = 12 }: { color: string; size?: number }) {
  return <View style={[styles.swatch, { width: size, height: size, backgroundColor: color }]} />;
}

const styles = StyleSheet.create({
  swatch: { borderRadius: RADIUS.cell },
});
