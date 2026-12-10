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
import { clientHost, codeShot, type AssistantChoice } from "./assistantGuide";
import { codeValidity, pairingLine } from "./assistantText";
import { Pictured } from "./AssistantGuideViews";
import { GuideShot } from "./GuideShot";

export interface AssistantCodeProps {
  choice: AssistantChoice;
  code: PairingCode;
  /** The MCP address the assistant adds as a connector. */
  url: string;
  now: number;
  today: string;
  connections: readonly Connection[];
  /** The connections there were when the code came: any other one came with it. */
  before: ReadonlySet<string>;
  renewing: boolean;
  onRenew: () => void;
}

/**
 * The guide's code step: the page the assistant opens (`apps/connector/src/pages.ts`) drawn with this code in its field, the two
 * steps on it, then the code itself, the one thing on the sheet set large, in the serif and tracked, so it reads off across a
 * desk. Under it whether an assistant came, and the warning the server's own page gives (docs/connector.md › Pairing and code
 * phishing). Once one came the sheet shows the end of the guide instead.
 */
export function AssistantCode({ choice, code, url, now, today, connections, before, renewing, onRenew }: AssistantCodeProps) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const validity = codeValidity(code.expiresAt, now, today);
  const line = pairingLine(connections, before);
  return (
    <>
      <Pictured picture={<GuideShot shot={codeShot(clientHost(choice))} url={url} code={code.code} />} steps={[{ title: "Code ins Feld tippen", detail: "Auf der Seite, die dein Assistent öffnet" }, { title: "Auf „Verbinden“ tippen", detail: null }]} />
      <Card label="Code">
        <View style={styles.block}>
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

const styles = StyleSheet.create({
  block: { gap: SPACE.xs, alignItems: "flex-start" },
  code: { letterSpacing: 2 },
  share: { marginTop: SPACE.s },
  status: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  statusText: { flex: 1 },
});
