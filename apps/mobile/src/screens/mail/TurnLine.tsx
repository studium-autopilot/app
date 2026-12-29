import type { MailSummary } from "@studium-autopilot/uni";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon, ICON, PRESSED_OPACITY, SPACE, TAP, Txt, useTheme } from "../../ui";
import { NO_SUBJECT, rowPerson } from "./mailText";

/** Under a mail on a page of its own: the ones before and after it in the list, each arrow at its side of the line. */
export function TurnLine({
  newer,
  older,
  onTurn,
}: {
  newer: MailSummary | null;
  older: MailSummary | null;
  onTurn: (mail: MailSummary) => void;
}) {
  if (!newer && !older) return null;
  return (
    <View style={styles.line}>
      {newer ? <Turn label="Neuere" mail={newer} onTurn={onTurn} /> : <View />}
      {older ? <Turn label="Ältere" mail={older} onTurn={onTurn} /> : null}
    </View>
  );
}

function Turn({
  label,
  mail,
  onTurn,
}: {
  label: "Neuere" | "Ältere";
  mail: MailSummary;
  onTurn: (mail: MailSummary) => void;
}) {
  const { colors } = useTheme();
  const back = label === "Neuere";
  const arrow = (
    <Icon
      name={back ? "chevron.left" : "chevron.right"}
      size={ICON.chevron}
      color={colors.accentText}
      weight="semibold"
    />
  );
  return (
    <Pressable
      onPress={() => onTurn(mail)}
      accessibilityRole="button"
      accessibilityLabel={`${label} Mail: ${rowPerson(mail.folder, mail.from, mail.to)}, ${mail.subject || NO_SUBJECT}`}
      style={({ pressed }) => [styles.turn, pressed ? { opacity: PRESSED_OPACITY } : null]}
    >
      {back ? arrow : null}
      <Txt variant="meta" weight="semibold" tone="accentText">
        {label}
      </Txt>
      {back ? null : arrow}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", justifyContent: "space-between" },
  turn: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, minHeight: TAP, minWidth: TAP },
});
