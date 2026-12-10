import type { Connection, PairingCode } from "@studium-autopilot/connector/client";
import { Platform, StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { CopyButton } from "../../ui/CopyButton";
import { Card } from "../../ui/Card";
import { Footnote } from "../../ui/Footnote";
import { Icon } from "../../ui/Icon";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { waitingSymbol } from "../../ui/waitingSymbol";
import { joinParts } from "../../ui/format";
import { useLayout } from "../../ui/useLayout";
import { codeValidity, pairingLine } from "./assistantText";

export interface AssistantCodeProps {
  code: PairingCode;
  now: number;
  today: string;
  connections: readonly Connection[];
  /** The connections there were when the code came: any other one came with it. */
  before: ReadonlySet<string>;
  renewing: boolean;
  onRenew: () => void;
}

/**
 * The guide's last step, on the page of ours the assistant opened (`apps/connector/src/pages.ts`): the two ways it offers, each
 * said as what to tap. "In der App bestätigen" where the page shows it (docs/connector.md › Approving in the app: on a computer
 * the QR code this phone scans), else the code, the one thing on the sheet set large, in the serif and tracked, so it reads off
 * across a desk. Under them whether an assistant came, and the warning the server's own page gives (docs/connector.md ›
 * Pairing and code phishing). Once one came the sheet shows the end of the guide instead.
 */
export function AssistantCode({ code, now, today, connections, before, renewing, onRenew }: AssistantCodeProps) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const validity = codeValidity(code.expiresAt, now, today);
  const line = pairingLine(connections, before);
  return (
    <>
      <View style={{ paddingHorizontal: pad }}>
        <Txt variant="body">Wähle auf der geöffneten Seite von Studium Autopilot einen der beiden Wege.</Txt>
      </View>
      <Card label="Mit einem Tipp">
        <View style={styles.block}>
          {APPROVE_LINES.map((text) => (
            <Txt key={text} variant="body">
              {text}
            </Txt>
          ))}
        </View>
      </Card>
      <Card label="Mit dem Code">
        <View style={styles.block}>
          <Txt variant="body">Gib diesen Code ins Feld „Code aus der App“ ein und tippe auf „Verbinden“.</Txt>
          <Txt variant="metric" tabular selectable strike={validity.expired} tone={validity.expired ? "faint" : "text"} style={styles.code}>
            {code.code}
          </Txt>
          <Txt variant="meta" tone={validity.expired ? "warn" : "muted"}>
            {validity.expired ? validity.text : joinParts(validity.text, "nur einmal gültig")}
          </Txt>
          {validity.expired ? (
            <Button label="Neuen Code anzeigen" variant="recommended" busy={renewing} onPress={onRenew} style={styles.share} />
          ) : (
            <CopyButton text={code.code} style={styles.share} />
          )}
        </View>
      </Card>
      <View style={[styles.status, { paddingHorizontal: pad }]} accessibilityLiveRegion="polite">
        <Icon name={line.connected ? "checkmark.circle.fill" : waitingSymbol(Platform.OS)} size={17} color={line.connected ? colors.good : colors.muted} />
        <Txt variant="body" tone={line.connected ? "good" : "muted"} style={styles.statusText}>
          {line.text}
        </Txt>
      </View>
      <Footnote>Gib den Code nur ein, wenn du selbst auf Verbinden getippt hast. Studium Autopilot fragt nie per Mail, Chat oder Telefon danach.</Footnote>
    </>
  );
}

/** The way without a code, where the page offers it: on this phone the button opens the app, on a computer a QR code does. */
const APPROVE_LINES: readonly string[] = [
  "Wenn auf der Seite „In der App bestätigen“ steht, tippe darauf. Am Computer erscheint ein QR-Code, den du mit der Handy-Kamera scannst.",
  "Bestätige danach hier in der App mit „Ja, verbinden“.",
];

const styles = StyleSheet.create({
  block: { gap: SPACE.s, alignItems: "flex-start" },
  code: { letterSpacing: 2 },
  share: { marginTop: SPACE.xs },
  status: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  statusText: { flex: 1 },
});
