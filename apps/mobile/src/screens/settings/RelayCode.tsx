import { Platform, StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { joinParts } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { waitingSymbol } from "../../ui/waitingSymbol";
import { codeValidity } from "./assistantText";
import { joinedLine } from "./relayText";

export interface RelayCodeProps {
  code: string;
  expiresAt: number;
  now: number;
  today: string;
  /** The labels of the devices that came with this code. */
  joined: readonly string[];
  renewing: boolean;
  onRenew: () => void;
}

/**
 * "Gerät hinzufügen" in `/abgleich`: the code, the one thing on the card set large in the serif and tracked, so it reads off
 * across a desk onto a PC's keyboard; under it until when it holds and **Neuer Code**, which replaces it. Under the card whether
 * a device came, by its label, so an unexpected one can be removed right below in the device list.
 */
export function RelayCode({ code, expiresAt, now, today, joined, renewing, onRenew }: RelayCodeProps) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const validity = codeValidity(expiresAt, now, today);
  const line = joinedLine(joined);
  return (
    <>
      <Card label="Gib diesen Code auf deinem anderen Gerät ein">
        <View style={styles.block}>
          <Txt variant="metric" tabular strike={validity.expired} tone={validity.expired ? "faint" : "text"} hyphens={false} style={styles.code}>
            {code}
          </Txt>
          <Txt variant="meta" tone={validity.expired ? "warn" : "muted"}>
            {validity.expired ? validity.text : joinParts(validity.text, "nur einmal gültig")}
          </Txt>
          <Button label="Neuer Code" variant={validity.expired ? "recommended" : "normal"} small busy={renewing} onPress={onRenew} style={styles.renew} />
        </View>
      </Card>
      <View style={[styles.status, { paddingHorizontal: pad }]} accessibilityLiveRegion="polite">
        <Icon name={line.joined ? "checkmark.circle.fill" : waitingSymbol(Platform.OS)} size={ICON.row} color={line.joined ? colors.good : colors.muted} />
        <Txt variant="body" tone={line.joined ? "good" : "muted"} style={styles.statusText}>
          {line.text}
        </Txt>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: SPACE.xs, alignItems: "flex-start" },
  code: { letterSpacing: 2 },
  renew: { marginTop: SPACE.s },
  status: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  statusText: { flex: 1 },
});
