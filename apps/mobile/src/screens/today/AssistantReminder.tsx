import type { SFSymbol } from "expo-symbols";
import { router } from "expo-router";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { reminderDue } from "../../state/assistantReminder";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { textScale, Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { useToast } from "../../ui/Toast";
import { useNow } from "../model/useNow";

/** What else a linked assistant does, after the documents' text, each in the words the consent uses for it. */
const MORE: readonly { symbol: SFSymbol; text: string }[] = [
  { symbol: "calendar", text: "Kennt Stundenplan, Fristen und Prüfungen" },
  { symbol: "rectangle.stack", text: "Schickt dir Karteikarten" },
  { symbol: "checklist", text: "Hakt Kapitel im Lernplan ab" },
];

/**
 * The window's width in points at the default text size from which the lead, the list and the buttons stand side by side: below
 * it (an iPad's portrait at large text, Split View) each column broke words (`web-shot.mjs --fit`).
 */
const SIDE_BY_SIDE = 1000;

/**
 * Atop Heute, every 14 days while this device could link an assistant and hasn't (`state/assistantReminder.ts`; Philip, 05.12.):
 * what a linked assistant does, led by what students gain most, the text of their ILIAS documents in the documents' colour, then
 * the rest with `muted` symbols. "Assistenten verbinden" opens the consent as Einstellungen' row does; it and Später put the card away for
 * 14 days. On a wide iPad window the lead, the list and the buttons stand side by side (`SIDE_BY_SIDE`), else under each
 * other; the two buttons stay on one line in both.
 */
export function AssistantReminder() {
  const { connector } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const { ms } = useNow();
  const { width, fontScale } = useWindowDimensions();
  const regular = width / textScale("body", fontScale) >= SIDE_BY_SIDE;
  const { categories } = useTheme();
  if (!reminderDue(connector.reminder, ms)) return null;
  const connect = () => {
    void actions.putAwayAssistantReminder();
    router.push("/ki-assistent");
  };
  const later = () => {
    void actions.putAwayAssistantReminder();
    toast({ text: "Jederzeit unter Einstellungen › KI-Assistenten." });
  };
  return (
    <Card label="KI-Assistent">
      <View style={regular ? styles.across : styles.down}>
        <View style={[styles.lead, regular ? styles.part : null]}>
          <Icon name="doc.text.magnifyingglass" size={ICON.bar} color={categories.documents} weight="medium" />
          <View style={styles.leadText}>
            <Txt variant="rowTitle">Frag Claude oder ChatGPT zu deinen ILIAS-Unterlagen</Txt>
            <Txt variant="meta" tone="muted">
              Dein Assistent durchsucht den Text deiner PDFs und nennt die Seite.
            </Txt>
          </View>
        </View>
        <View style={[styles.more, regular ? styles.part : null]}>
          {MORE.map((item) => (
            <View key={item.symbol} style={styles.item}>
              <Icon name={item.symbol} size={ICON.symbol} />
              <Txt variant="meta" style={styles.itemText}>
                {item.text}
              </Txt>
            </View>
          ))}
        </View>
        <View style={styles.buttons}>
          <Button label="Assistenten verbinden" variant="recommended" onPress={connect} />
          <Button label="Später" variant="quiet" onPress={later} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  across: { flexDirection: "row", alignItems: "center", gap: SPACE.l },
  down: { gap: SPACE.m },
  part: { flex: 1, minWidth: 0 },
  lead: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  leadText: { flex: 1, minWidth: 0, gap: 2 },
  more: { gap: SPACE.xs },
  item: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  itemText: { flex: 1, minWidth: 0 },
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.s },
});
