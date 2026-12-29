import type { SFSymbol } from "expo-symbols";
import { router } from "expo-router";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { reminderDue } from "../../state/assistantReminder";
import { setupToResume } from "../../state/assistantSetup";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, Card, Icon, ICON, SPACE, textScale, Txt, useLayout, useTheme, useToast } from "../../ui";
import { useNow } from "../model/useNow";
import { choiceNamed, GUIDES } from "../settings/assistantGuide";

/** What else a linked assistant does, after the documents' text, each in the words the consent uses for it. */
const MORE: readonly { symbol: SFSymbol; text: string }[] = [
  { symbol: "calendar", text: "Kennt Stundenplan, Fristen und Prüfungen" },
  { symbol: "rectangle.stack", text: "Schreibt und verbessert Karteikarten" },
  { symbol: "checklist", text: "Hakt Kapitel im Lernplan ab" },
];

/**
 * The page's width in points at the default text size from which the lead, the list and the buttons stand side by side: below
 * it (an iPad's portrait at large text, Split View) each column broke words (`web-shot.mjs --fit`).
 */
const SIDE_BY_SIDE = 1000;

/**
 * Atop Heute, every 14 days while this device could link an assistant and hasn't (`state/assistantReminder.ts`; Philip, 05.12.):
 * what a linked assistant does, led by what students gain most, the text of their ILIAS documents in the documents' colour, then
 * the rest with `muted` symbols. "Assistenten verbinden" opens the consent as Einstellungen' row does; it and Später put the card away for
 * 14 days. On a wide iPad page the lead, the list and the buttons stand side by side (`SIDE_BY_SIDE`), else under each
 * other; the two buttons stay on one line in both.
 */
export function AssistantReminder() {
  const connector = useSnapshotSelector((s) => s.connector);
  const actions = useActions();
  const toast = useToast();
  const { ms } = useNow();
  const { fontScale } = useWindowDimensions();
  const { width } = useLayout();
  const regular = width / textScale("body", fontScale) >= SIDE_BY_SIDE;
  const { categories } = useTheme();
  const begun = choiceNamed(setupToResume(connector, ms)?.choice ?? "");
  if (begun) return <GoOn name={GUIDES[begun].name} />;
  if (!reminderDue(connector.reminder, ms)) return null;
  const connect = () => {
    void actions.connector.putAwayAssistantReminder();
    router.push("/ki-assistent");
  };
  const later = () => {
    void actions.connector.putAwayAssistantReminder();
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

/**
 * A setup the student began and the app was closed on (`state/assistantSetup.ts`): the guide sends them to another app, and coming
 * back to Heute they would find nothing of it.
 */
function GoOn({ name }: { name: string }) {
  const actions = useActions();
  return (
    <Card label="KI-Assistent">
      <View style={styles.down}>
        <Txt variant="rowTitle">{`${name} ist noch nicht verbunden`}</Txt>
        <View style={styles.buttons}>
          <Button label="Weiter verbinden" variant="recommended" onPress={() => router.push("/ki-assistent")} />
          <Button label="Nicht mehr" variant="quiet" onPress={() => void actions.connector.keepAssistantSetup(null)} />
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
