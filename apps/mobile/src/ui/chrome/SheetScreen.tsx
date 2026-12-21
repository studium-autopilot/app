import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Screen } from "./Screen";
import { SheetBar, type SheetAction } from "./SheetBar";
import { useSheetFloat } from "./sheetFloat";

export interface SheetScreenProps {
  title: string;
  /** "Fertig" by default; forms say "Abbrechen". */
  closeLabel?: string;
  /** A form's main action, on the right of the bar ("Hinzufügen"). */
  action?: SheetAction;
  keyboard?: boolean;
  gap?: number;
  children: ReactNode;
}

/**
 * A route shown as a form sheet, with its own bar pinned inside the scroll view. The native header of a form sheet overlapped
 * the first field, and a bar above the scroll view didn't show at all, so the bar is the scroll view's sticky first child. What
 * floats over sheets (`useSheetFloat`) lies over the scroll view.
 */
export function SheetScreen({ title, closeLabel = "Fertig", action, keyboard, gap, children }: SheetScreenProps) {
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const Float = useSheetFloat();
  const screen = (
    <Screen
      keyboard={keyboard}
      gap={gap}
      header={<SheetBar title={title} closeLabel={closeLabel} onClose={close} action={action} />}
    >
      {children}
    </Screen>
  );
  if (!Float) return screen;
  return (
    <View style={styles.fill}>
      {screen}
      <Float />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
