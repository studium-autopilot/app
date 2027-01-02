import type { BerlinTime, Contact, Person } from "@studium-autopilot/core";
import { useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import { ContactActionStrip, ContactButtons } from "./ContactActions";
import {
  addressLine,
  caption,
  hoursDetail,
  hoursLabel,
  mapsHint,
  openAddress,
  personActions,
  showsAudiences,
  SLOT_WORD,
  slotLines,
} from "./contactText";
import { OpeningMark, statusWord } from "./OpeningMark";
import { contactStatus } from "./openingStatus";
import { Card, DenseRow, Icon, ICON, partRuns, PRESSED_OPACITY, SPACE, TAP, Txt, useLayout, useTheme } from "../../ui";

/**
 * One office: what it is for, its hours for the student's degree with today's line in the accent while it is to come ("heute")
 * and in green while it is open ("jetzt"), the people to write to, the address (Apple Maps; on Android the student's map app) and its actions:
 * "Termin buchen" where the office books online, E-Mail, Anrufen, its Webseite.
 */
export function ContactCard({ contact, now }: { contact: Contact; now: BerlinTime }) {
  return (
    <Card>
      <View style={styles.head}>
        <Txt variant="rowTitle">{contact.name}</Txt>
        <Txt variant="meta" tone="muted">
          {contact.about}
        </Txt>
      </View>
      <ContactFacts contact={contact} now={now} />
      <ContactButtons contact={contact} />
    </Card>
  );
}

/**
 * An office as one row on a phone: its name with when it is open at the line's end (`OpeningMark`), and what one comes for; a
 * tap opens its details under it, the actions first, as iOS's contact card has them. At the accessibility text sizes the time
 * leads the line under the name instead.
 */
export function ContactRow({ contact, now }: { contact: Contact; now: BerlinTime }) {
  const { pad, largeText } = useLayout();
  const [open, setOpen] = useState(false);
  const status = contactStatus(contact, now);
  return (
    <View>
      <DenseRow
        title={contact.name}
        aside={status && !largeText ? <OpeningMark status={status} /> : undefined}
        states={status && largeText ? [statusWord(status)] : undefined}
        meta={caption(contact.about)}
        end={{ kind: "disclosure", open }}
        onPress={() => setOpen((was) => !was)}
        accessibilityLabel={[contact.name, status?.spoken, contact.about, open ? "Angaben schließen" : "Angaben öffnen"]
          .filter(Boolean)
          .join(", ")}
      />
      {open ? (
        <View style={[styles.details, { paddingHorizontal: pad, paddingBottom: pad }]}>
          <ContactActionStrip contact={contact} />
          <ContactFacts contact={contact} now={now} />
        </View>
      ) : null}
    </View>
  );
}

/** Hours, people and address. */
function ContactFacts({ contact, now }: { contact: Contact; now: BerlinTime }) {
  const { colors } = useTheme();
  const { address } = contact;
  const audiences = showsAudiences(contact.hours);
  return (
    <>
      {contact.hours.map((hours, index) => {
        const detail = hoursDetail(hours);
        return (
          <View key={index} style={styles.hours}>
            <Txt variant="meta" tone="muted" weight="semibold" style={styles.label}>
              {hoursLabel(hours, audiences)}
            </Txt>
            <View style={styles.times}>
              {slotLines(hours, now).map((line) => (
                <Txt
                  key={line.text}
                  variant="meta"
                  tone={line.state === "now" ? "good" : line.state ? "accentText" : "text"}
                  weight={line.state ? "semibold" : undefined}
                  tabular
                >
                  {partRuns([line.text, line.state && SLOT_WORD[line.state]]).join("")}
                </Txt>
              ))}
              {detail ? (
                <Txt variant="meta" tone="muted">
                  {detail}
                </Txt>
              ) : null}
            </View>
          </View>
        );
      })}
      {contact.people?.map((person) => (
        <PersonLine key={person.name} person={person} />
      ))}
      {address ? (
        <Pressable
          onPress={() => void openAddress(address, Platform.OS, (url) => Linking.openURL(url))}
          accessibilityRole="link"
          accessibilityHint={mapsHint(Platform.OS)}
          hitSlop={{ top: SPACE.xs, bottom: SPACE.xs }}
          style={({ pressed }) => [styles.address, pressed ? { opacity: PRESSED_OPACITY } : null]}
        >
          <Icon name="mappin.and.ellipse" size={ICON.symbol} color={colors.muted} />
          <Txt variant="meta" style={styles.addressText}>
            {addressLine(address, contact.room)}
          </Txt>
          <Icon name="map" size={ICON.symbol} color={colors.faint} />
        </Pressable>
      ) : null}
    </>
  );
}

/** A person to contact: name, role and room; the line writes the mail and calls their phone where listed. */
export function PersonLine({ person }: { person: Person }) {
  const { colors } = useTheme();
  const actions = personActions(person);
  const text = (
    <View style={styles.title}>
      <Txt variant="meta" weight="semibold">
        {person.name}
      </Txt>
      {actions.meta ? (
        <Txt variant="meta" tone="muted">
          {actions.meta}
        </Txt>
      ) : null}
    </View>
  );
  const header = actions.email ? (
    <Pressable
      onPress={() => void Linking.openURL(actions.email!.url)}
      accessibilityRole="link"
      accessibilityLabel={actions.email.label}
      hitSlop={{ top: SPACE.xs, bottom: actions.phone ? 0 : SPACE.xs }}
      style={({ pressed }) => [styles.personLine, pressed ? { opacity: PRESSED_OPACITY } : null]}
    >
      {text}
      <Icon name="envelope" size={ICON.symbol} color={colors.accentText} />
    </Pressable>
  ) : (
    <View style={styles.personLine}>{text}</View>
  );
  if (!actions.phone) return header;
  return (
    <View>
      {header}
      <Pressable
        onPress={() => void Linking.openURL(actions.phone!.url)}
        accessibilityRole="link"
        accessibilityLabel={actions.phone.label}
        hitSlop={{ top: 0, bottom: SPACE.xs }}
        style={({ pressed }) => [styles.personPhone, pressed ? { opacity: PRESSED_OPACITY } : null]}
      >
        <Icon name="phone" size={ICON.symbol} color={colors.accentText} />
        <Txt variant="meta" tone="accentText" tabular>
          {actions.phone.display}
        </Txt>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  details: { gap: SPACE.s },
  head: { gap: 1, marginBottom: SPACE.xs },
  title: { flex: 1, minWidth: 0, gap: 1 },
  hours: { flexDirection: "row", gap: SPACE.s },
  label: { width: 96 },
  times: { flex: 1, minWidth: 0, gap: 1 },
  personLine: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: 36 },
  personPhone: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: 32 },
  address: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: TAP - 8 },
  addressText: { flex: 1, minWidth: 0 },
});
