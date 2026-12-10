import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useLayout } from "../../ui/useLayout";
import { roomSideBySide } from "./sideBySide";

/**
 * Whether the module page puts its two columns side by side: on a wide iPad whose window has the room for its text size
 * (`roomSideBySide`), not at the accessibility text sizes, where a 5/12 column broke "Übungs|blatt" and "Komparativ|e-statische"
 * inside the word (fit sweep, 30.11.).
 */
export function useSideBySide(): boolean {
  const { wide, largeText, width } = useLayout();
  const { fontScale } = useWindowDimensions();
  return wide && !largeText && roomSideBySide(width, fontScale);
}

/**
 * The module page's two parts side by side (`useSideBySide`; Philip, 06.12.: "Überblick and Unterlagen makes sense as
 * columns"), each at its own height and nothing scrolling alone: Überblick (`left`: the next dates, the own courses, Modulinfo)
 * beside the Unterlagen (`right`), 5 : 7. The tree is the wider part: its folders stand in, its rows carry their dates at the
 * right, and Überblick got short once the Lernplan and "Neu und geändert" left the page. `gap` parts the areas.
 */
export function ModuleColumns({ left, right, gap }: { left: ReactNode; right: ReactNode; gap: number }) {
  return (
    <View style={[styles.columns, { gap }]}>
      <View style={[styles.left, { gap }]}>{left}</View>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", alignItems: "flex-start" },
  left: { flex: 5, minWidth: 0 },
  right: { flex: 7, minWidth: 0 },
});
