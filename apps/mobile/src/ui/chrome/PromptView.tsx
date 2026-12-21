import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Button } from "../primitives/Button";
import { staysOpen, type PromptModel } from "./dialogModel";
import { Txt } from "../primitives/Text";
import { TextField } from "../primitives/TextField";
import { RADIUS, SCRIM, SPACE } from "../tokens/theme";
import { useEscape } from "./useEscape";
import { useTheme } from "../tokens/useTheme";

/** A dialog's widest, as Material's. */
const MAX_WIDTH = 560;
/** An alert's widest: its message reads as a short paragraph, not one line across the window. */
const ALERT_WIDTH = 420;

/**
 * Android's text prompt (`prompt.android.ts`): a dialog with the title, the message, a field holding the default text, and the
 * buttons in the caller's order (dismissing ones first, as Android places them, so "Abbrechen" before "Sichern"). Return runs the
 * last button that doesn't cancel; the back button, Escape and a tap on the scrim run the cancel button. Without `field` it is
 * the Windows app's alert (`alertModel`), which only a button closes where none cancels.
 */
export function PromptView({
  prompt,
  onAnswer,
}: {
  prompt: PromptModel;
  onAnswer: (button: number | null, value: string) => void;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [value, setValue] = useState(prompt.initial);
  const dismiss = () => (staysOpen(prompt) ? undefined : onAnswer(prompt.cancel, value));
  useEscape(dismiss);
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
    >
      <View style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
          onPress={dismiss}
          accessible={false}
          importantForAccessibility="no"
        />
        <View
          accessibilityViewIsModal
          role={prompt.field ? "dialog" : "alertdialog"}
          aria-label={Platform.OS === "web" ? prompt.title : undefined}
          style={[
            styles.dialog,
            {
              backgroundColor: colors.card,
              width: Math.min(prompt.field ? MAX_WIDTH : ALERT_WIDTH, width - 2 * SPACE.xl),
            },
          ]}
        >
          <View accessible accessibilityRole="header">
            <Txt variant="section">{prompt.title}</Txt>
          </View>
          {prompt.message ? <Txt tone="muted">{prompt.message}</Txt> : null}
          {prompt.field ? (
            <TextField
              value={value}
              onChangeText={setValue}
              autoFocus
              selectTextOnFocus
              secureTextEntry={prompt.secure}
              accessibilityLabel={prompt.title}
              returnKeyType="done"
              onSubmitEditing={() => (prompt.submit !== null ? onAnswer(prompt.submit, value) : undefined)}
            />
          ) : null}
          <View style={styles.buttons}>
            {prompt.buttons.map((button, index) => (
              <Button
                key={index}
                label={button.label}
                variant={index === prompt.submit ? "recommended" : "quiet"}
                destructive={button.role === "destructive"}
                onPress={() => onAnswer(index, value)}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: "center", justifyContent: "center" },
  dialog: { borderRadius: RADIUS.overlay, padding: SPACE.xl, gap: SPACE.l },
  buttons: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: SPACE.s },
});
