import type { MailSummary } from "@studium-autopilot/uni";
import { StyleSheet, View } from "react-native";
import { Button, SPACE, Txt } from "../../ui";
import { mailKey } from "./mailStore";
import type { MailActions } from "./useMailActions";

/** Under the head while mails are being picked: how many, all of them at once, and what to do with them. */
export function PickedBar({
  picked,
  shown,
  actions,
  onPick,
  onDone,
}: {
  picked: readonly MailSummary[];
  /** The mails in the list now. */
  shown: readonly MailSummary[];
  actions: MailActions;
  /** By `mailKey`. */
  onPick: (mails: ReadonlySet<string>) => void;
  /** The mails went or were marked: picking ends. */
  onDone: () => void;
}) {
  const none = !picked.length;
  const all = picked.length === shown.length && !none;
  const unread = picked.some((mail) => !mail.seen);
  const folder = shown[0]?.folder;
  const written = folder === "sent" || folder === "drafts";
  const then = (work: Promise<unknown>) => {
    onDone();
    void work;
  };
  return (
    <View style={styles.bar}>
      <View style={styles.line}>
        <Txt variant="meta" tone="muted" style={styles.flex}>
          {none ? "Mails auswählen" : `${picked.length} ausgewählt`}
        </Txt>
        <Button
          label={all ? "Keine" : "Alle"}
          accessibilityLabel={all ? "Auswahl aufheben" : "Alle geladenen auswählen"}
          variant="quiet"
          small
          flush="trailing"
          disabled={!shown.length}
          onPress={() => onPick(new Set(all ? [] : shown.map(mailKey)))}
        />
      </View>
      <View style={styles.actions}>
        {written ? null : (
          <Button
            label={unread || none ? "Gelesen" : "Ungelesen"}
            small
            disabled={none}
            onPress={() => then(actions.mark(picked, "seen", unread))}
          />
        )}
        <Button label="Verschieben" small disabled={none} onPress={() => actions.moveSomewhere(picked, onDone)} />
        {folder === "trash" ? null : (
          <Button label="Löschen" small destructive disabled={none} onPress={() => then(actions.remove(picked))} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: SPACE.xs },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  flex: { flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
});
