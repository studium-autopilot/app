import { CAMPUS_LINK_DOMAINS, isAllowedLink, type Contact } from "@studium-autopilot/core";
import type { SFSymbol } from "expo-symbols";
import { Linking, StyleSheet, View } from "react-native";
import { ActionTile, Button, SPACE, useLayout } from "../../ui";
import { contactActions, mailUrl, telUrl } from "./contactText";

/** A link from the bundled directory opens only on its allowed hosts, as every link the app opens. */
export function openCampusLink(url: string): void {
  if (isAllowedLink(url, CAMPUS_LINK_DOMAINS)) void Linking.openURL(url);
}

interface Action {
  key: string;
  label: string;
  /** On a quarter of a phone's width. */
  short: string;
  icon: SFSymbol;
  onPress: () => void;
  recommended?: boolean;
  spoken?: string;
}

/** What one can do with an office: "Termin buchen" where it books online, E-Mail, Anrufen, its Webseite. */
function actionsOf(contact: Contact): Action[] {
  const { booking, email, phone } = contactActions(contact);
  const actions: Action[] = [];
  if (booking)
    actions.push({
      key: "booking",
      label: "Termin buchen",
      short: "Termin",
      icon: "calendar.badge.plus",
      onPress: () => openCampusLink(booking),
      recommended: true,
    });
  if (email)
    actions.push({
      key: "email",
      label: "E-Mail",
      short: "E-Mail",
      icon: "envelope",
      onPress: () => void Linking.openURL(mailUrl(email)),
    });
  if (phone)
    actions.push({
      key: "phone",
      label: "Anrufen",
      short: "Anrufen",
      icon: "phone",
      onPress: () => void Linking.openURL(telUrl(phone)),
    });
  actions.push({
    key: "web",
    label: "Webseite",
    short: "Webseite",
    icon: "safari",
    onPress: () => openCampusLink(contact.web),
    spoken: `Webseite: ${contact.name}`,
  });
  return actions;
}

/** The actions as buttons at a card's end (iPad), and on a phone at the accessibility text sizes. */
export function ContactButtons({ contact }: { contact: Contact }) {
  return (
    <View style={styles.buttons}>
      {actionsOf(contact).map((action) => (
        <Button
          key={action.key}
          label={action.label}
          icon={action.icon}
          variant={action.recommended ? "recommended" : "normal"}
          small
          onPress={action.onPress}
          accessibilityLabel={action.spoken}
        />
      ))}
    </View>
  );
}

/** The actions side by side over an open office's hours, symbol over word, as iOS's contact card has them. */
export function ContactActionStrip({ contact }: { contact: Contact }) {
  const { largeText } = useLayout();
  if (largeText) return <ContactButtons contact={contact} />;
  return (
    <View style={styles.strip}>
      {actionsOf(contact).map((action) => (
        <ActionTile
          key={action.key}
          label={action.short}
          icon={action.icon}
          recommended={action.recommended}
          onPress={action.onPress}
          accessibilityLabel={action.spoken ?? action.label}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  strip: { flexDirection: "row", gap: SPACE.s },
});
