import type { MailAddress, MailSummary } from "@studium-autopilot/uni";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { copyText } from "../../platform/copyText";
import { PRESSED_OPACITY, showActionSheet, SPACE, Txt, useTheme, useToast } from "../../ui";
import { addressField, mailTime, peopleLine, personOf } from "./mailText";
import { MailStates, mailStates } from "./MailStates";

/**
 * Who wrote, first, as Mail and Outlook lead (review o4: beside the text the sender was read after it): the sender's name in the
 * rows' title weight with the time at the line's end, the address under it, then An and Kopie, and what the list says of the mail
 * ("markiert", "beantwortet"); a hairline closes it. A press on the sender says what can be done with the address; a long list
 * of recipients opens in place.
 */
export function MailHead({
  summary,
  cc,
  bcc,
  onSearch,
}: {
  summary: MailSummary;
  cc: readonly MailAddress[];
  bcc: readonly MailAddress[];
  /** Finds every mail with an address. */
  onSearch: (address: string) => void;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const { from, to } = summary;
  const name = from?.name?.trim();
  const ask = (person: MailAddress) =>
    showActionSheet(
      {
        title: person.address,
        options: ["Neue Mail", "Mails mit dieser Person suchen", "Adresse kopieren", "Abbrechen"],
        cancelButtonIndex: 3,
      },
      (index) => {
        if (index === 0) router.push({ pathname: "/mail-neu", params: { an: addressField([person]) } });
        if (index === 1) onSearch(person.address);
        if (index === 2) void copyText(person.address).then((copied) => copied && toast({ text: "Adresse kopiert." }));
      },
    );
  const sender = (
    <View style={styles.sender}>
      <Txt variant="rowTitle" style={styles.from}>
        {from ? personOf(from) : "Unbekannter Absender"}
      </Txt>
      {from && name ? (
        <Txt variant="meta" tone="muted">
          {from.address}
        </Txt>
      ) : null}
    </View>
  );
  const states = mailStates(summary, false);
  return (
    <View style={[styles.head, { borderBottomColor: colors.border }]}>
      <View style={styles.fromLine}>
        {from ? (
          <Pressable
            onPress={() => ask(from)}
            accessibilityRole="button"
            accessibilityLabel={`Absender: ${personOf(from)}, ${from.address}`}
            hitSlop={SPACE.xs}
            style={({ pressed }) => [styles.from, pressed ? { opacity: PRESSED_OPACITY } : null]}
          >
            {sender}
          </Pressable>
        ) : (
          sender
        )}
        <Txt variant="meta" tone="muted" tabular>
          {mailTime(summary.receivedAt)}
        </Txt>
      </View>
      {to.length ? <People label="An" people={to} /> : null}
      {cc.length ? <People label="Kopie" people={cc} /> : null}
      {bcc.length ? <People label="Blindkopie" people={bcc} /> : null}
      {states.length ? <MailStates states={states} /> : null}
    </View>
  );
}

/** Up to three people in full, more as "Anna, Ben und 12 weitere" until pressed. */
function People({ label, people }: { label: string; people: readonly MailAddress[] }) {
  const [open, setOpen] = useState(false);
  const short = open ? null : peopleLine(people);
  const line = (
    <Txt variant="meta" tone="muted" selectable={!short}>
      <Txt variant="meta" weight="semibold">
        {`${label} `}
      </Txt>
      {short ?? addressField(people)}
    </Txt>
  );
  if (!short) return line;
  return (
    <Pressable
      onPress={() => setOpen(true)}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${short}`}
      accessibilityHint="Zeigt alle"
      accessibilityState={{ expanded: false }}
      hitSlop={SPACE.xs}
    >
      {line}
    </Pressable>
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
  sender: { gap: 2 },
  from: { flexShrink: 1 },
});
