import { CAMPUS_LINK_DOMAINS, isAllowedLink, type Contact } from "@studium-autopilot/core";
import type { SFSymbol } from "expo-symbols";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Button, Icon, ICON, PRESSED_OPACITY, RADIUS, SPACE, Txt, useLayout, useTheme } from "../../ui";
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
  const { colors } = useTheme();
  const { largeText } = useLayout();
  if (largeText) return <ContactButtons contact={contact} />;
  return (
    <View style={styles.strip}>
      {actionsOf(contact).map((action) => (
        <Pressable
          key={action.key}
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.spoken ?? action.label}
          style={({ pressed }) => [
            styles.action,
            action.recommended
              ? { backgroundColor: colors.accentSoft, borderColor: colors.accentText }
              : { backgroundColor: colors.surface2, borderColor: colors.surface2 },
            pressed ? styles.pressed : null,
          ]}
        >
          <Icon name={action.icon} size={ICON.row} color={colors.accentText} />
          <Txt variant="label" tone="accentText" hyphens={false}>
            {action.short}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  strip: { flexDirection: "row", gap: SPACE.s },
  action: {
    flex: 1,
    // An office with a website only: a button, not a bar across the page.
    maxWidth: 120,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACE.xs,
    borderWidth: 1,
    borderRadius: RADIUS.control,
  },
  pressed: { opacity: PRESSED_OPACITY },
});
