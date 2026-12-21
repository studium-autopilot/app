import { StyleSheet, View } from "react-native";
import { Button } from "./Button";
import { Txt } from "./Text";
import { SPACE } from "../tokens/theme";

/** One sentence where the content would be, then the next step as the main button (the page's only action). Never an empty table. */
export function EmptyState({ text, action }: { text: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.empty}>
      <Txt tone="muted">{text}</Txt>
      {action ? <Button label={action.label} onPress={action.onPress} variant="main" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { gap: SPACE.m, paddingVertical: SPACE.m },
});
