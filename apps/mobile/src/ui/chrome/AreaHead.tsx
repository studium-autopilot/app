import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";

/** An area's head on a long page (design.md, Levels of a page): the serif at the `area` size, starting at the margin where the cards begin. */
export function AreaHead({ children }: { children: string }) {
  return (
    <View accessibilityRole="header">
      <Txt variant="area" style={styles.flex}>
        {children}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
