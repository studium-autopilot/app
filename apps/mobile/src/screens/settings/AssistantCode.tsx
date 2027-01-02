import type { Connection, PairingCode } from "@studium-autopilot/connector/client";
import { Platform, StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import {
  Button,
  Card,
  concentric,
  CopyButton,
  Footnote,
  Icon,
  ICON,
  joinParts,
  RADIUS,
  SPACE,
  Txt,
  useLayout,
  useTheme,
  waitingSymbol,
} from "../../ui";
import { codeTroubles, GUIDES } from "./assistantGuide";
import type { AssistantChoice } from "./assistantGuideTypes";
import { codeValidity, pairingLine } from "./assistantText";
import { GuideHelp } from "./GuideHelp";

export interface AssistantCodeProps {
  choice: AssistantChoice;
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
 * The guide's last step, on the page of ours the assistant opened (`apps/connector/src/pages.ts`, `approvalPages.ts`): the
 * one-time pairing code as the focal element (set large in the serif, tracked, with Kopieren beside it so it reads off across a
 * desk and fits without scrolling on iPad). For known CIMD clients (`approvable`), a quiet card beneath describes the exact in-app
 * approval flow when the page offers "In der App bestätigen" ("App öffnen" on touch devices, "In der Windows-App öffnen" on a
 * Windows PC, QR code on a computer, then "Ja, verbinden" here). Under them live status, the anti-phishing warning and what can go
 * wrong.
 */
export function AssistantCode({
  choice,
  code,
  now,
  today,
  connections,
  before,
  renewing,
  onRenew,
}: AssistantCodeProps) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const validity = codeValidity(code.expiresAt, now, today);
  const line = pairingLine(connections, before);
  const showApprove = GUIDES[choice].approvable;
  const boxRadius = concentric(RADIUS.card, pad, RADIUS.control);
  return (
    <>
      <Card>
        <View style={styles.codeCard}>
          <Txt variant="body">
            Gib diesen Code auf der geöffneten Seite von Studium Autopilot ein und tippe auf „Verbinden“.
          </Txt>
          <View
            style={[
              styles.codeBox,
              { backgroundColor: colors.bg, borderColor: colors.border, borderRadius: boxRadius },
            ]}
          >
            <View style={styles.codeMeta}>
              <Txt
                variant="metric"
                tabular
                selectable
                strike={validity.expired}
                tone={validity.expired ? "faint" : "text"}
                hyphens={false}
                style={styles.code}
              >
                {code.code}
              </Txt>
              <Txt variant="meta" tone={validity.expired ? "warn" : "muted"}>
                {validity.expired ? validity.text : joinParts(validity.text, "nur einmal gültig")}
              </Txt>
            </View>
            {validity.expired ? (
              <Button label="Neuer Code" variant="recommended" small busy={renewing} onPress={onRenew} />
            ) : (
              <CopyButton text={code.code} />
            )}
          </View>
        </View>
      </Card>
      {showApprove ? (
        <Card label="Ohne Code">
          <Txt variant="body">
            Steht auf der Seite „In der App bestätigen“, tippe darauf und dann auf{" "}
            {desktopScreens() ? "„In der Windows-App öffnen“" : "„App öffnen“ (am Computer: QR-Code scannen)"}.
            Bestätige danach hier mit „Ja, verbinden“.
          </Txt>
        </Card>
      ) : null}
      <View style={[styles.status, { paddingHorizontal: pad }]} accessibilityLiveRegion="polite">
        <Icon
          name={line.connected ? "checkmark.circle.fill" : waitingSymbol(Platform.OS)}
          size={ICON.row}
          color={line.connected ? colors.good : colors.muted}
        />
        <Txt variant="body" tone={line.connected ? "good" : "muted"} style={styles.statusText}>
          {line.text}
        </Txt>
      </View>
      <Footnote>
        Gib den Code nur ein, wenn du selbst auf „Verbinden“ getippt hast. Studium Autopilot fragt nie per Mail, Chat
        oder Telefon danach.
      </Footnote>
      <GuideHelp troubles={codeTroubles(choice)} help={null} />
    </>
  );
}

const styles = StyleSheet.create({
  codeCard: { gap: SPACE.m },
  codeBox: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.m,
    padding: SPACE.m,
    borderWidth: 1,
  },
  codeMeta: { flexGrow: 1, flexShrink: 1, flexBasis: 170, gap: 2 },
  code: { letterSpacing: 2 },
  status: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  statusText: { flex: 1 },
});
