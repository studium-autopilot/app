import { Linking, StyleSheet, View } from "react-native";
import { installedRuntime } from "../../native/installedRuntime";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { APP_STORE_URL, shouldOfferStoreUpdate, STORE_UPDATE_TEXT } from "./storeUpdate";

/** The binary doesn't change while the app runs: read once. */
const offered = shouldOfferStoreUpdate(installedRuntime());

/**
 * Atop Heute on a binary that gets no more updates (`storeUpdate.ts`): what to do as the title, why in one muted line, and one
 * button to the App Store page. A card, not a quiet line: it is the one way these students learn there is a
 * newer app, and the last update they get can't come back to say it again. Calm, without warn or a symbol: nothing broke, the
 * app works as it did. No Später: it would hide it for good on the binary that needs it; it goes by itself with the new
 * version, whose runtime never shows it. On an iPad the button stands beside the text, on a phone under it.
 */
export function StoreUpdateCard() {
  const { regular } = useLayout();
  if (!offered) return null;
  return (
    <Card>
      <View style={regular ? styles.across : styles.down}>
        <View style={[styles.text, regular ? styles.part : null]}>
          <Txt variant="rowTitle">{STORE_UPDATE_TEXT.title}</Txt>
          <Txt variant="meta" tone="muted">
            {STORE_UPDATE_TEXT.detail}
          </Txt>
        </View>
        <View style={styles.buttons}>
          <Button label={STORE_UPDATE_TEXT.button} icon="arrow.up.forward.app" variant="recommended" onPress={() => void Linking.openURL(APP_STORE_URL)} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  across: { flexDirection: "row", alignItems: "center", gap: SPACE.l },
  down: { gap: SPACE.m },
  part: { flex: 1, minWidth: 0 },
  text: { gap: 2 },
  buttons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
});
