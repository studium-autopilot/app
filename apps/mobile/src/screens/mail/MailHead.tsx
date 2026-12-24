import type { MailAddress } from "@studium-autopilot/uni";
import { StyleSheet, View } from "react-native";
import { SPACE, Txt, useTheme } from "../../ui";
import { addressField, mailTime, personOf } from "./mailText";

/**
 * Who wrote, first, as Mail and Outlook lead (review o4: beside the text the sender was read after it): the sender's name in the
 * rows' title weight with the time at the line's end, the address under it, then An and Kopie, and "markiert" as the list says it; a
 * hairline closes it.
 */
export function MailHead({
  from,
  to,
  cc,
  receivedAt,
  flagged,
}: {
  from: MailAddress | null;
  to: readonly MailAddress[];
  cc: readonly MailAddress[];
  receivedAt: number;
  flagged: boolean;
}) {
  const { colors } = useTheme();
  const name = from?.name?.trim();
  return (
    <View style={[styles.head, { borderBottomColor: colors.border }]}>
      <View style={styles.fromLine}>
        <Txt variant="rowTitle" selectable style={styles.from}>
          {from ? personOf(from) : "Unbekannter Absender"}
        </Txt>
        <Txt variant="meta" tone="muted" tabular>
          {mailTime(receivedAt)}
        </Txt>
      </View>
      {from && name ? (
        <Txt variant="meta" tone="muted" selectable>
          {from.address}
        </Txt>
      ) : null}
      {to.length ? <HeadLine label="An" text={addressField(to)} /> : null}
      {cc.length ? <HeadLine label="Kopie" text={addressField(cc)} /> : null}
      {flagged ? (
        <Txt variant="meta" weight="semibold" tone="warn">
          markiert
        </Txt>
      ) : null}
    </View>
  );
}

function HeadLine({ label, text }: { label: string; text: string }) {
  return (
    <Txt variant="meta" tone="muted" selectable>
      <Txt variant="meta" weight="semibold">
        {`${label} `}
      </Txt>
      {text}
    </Txt>
  );
}

const styles = StyleSheet.create({
  head: { gap: 2, paddingBottom: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth },
  // The time beside the name where both fit, else under it.
  fromLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: SPACE.m,
    marginBottom: 2,
  },
  from: { flexShrink: 1 },
});
