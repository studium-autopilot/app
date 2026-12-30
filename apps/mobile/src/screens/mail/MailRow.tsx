import type { MailSummary } from "@studium-autopilot/uni";
import { memo } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { DenseRow, joinParts, SPACE, type SwipeAction, SwipeRow, Txt, useTheme } from "../../ui";
import { usePreview } from "./mailPreviews";
import { MailStates, mailStates } from "./MailStates";
import { groupedTime, listTime, NO_SUBJECT, rowPerson } from "./mailText";

/** What the list does with a row; the same object for every row, so a long list doesn't draw anew with each change. */
export interface RowActions {
  open: (mail: MailSummary) => void;
  menu: (mail: MailSummary) => void;
  toggle: (mail: MailSummary) => void;
  remove: (mail: MailSummary) => void;
  setSeen: (mail: MailSummary, seen: boolean) => void;
}

export interface MailRowProps {
  mail: MailSummary;
  today: string;
  /** Under a day's label the row needn't say the near days again. */
  grouped: boolean;
  /** The mail open beside the list: it stands on the accent's tint. */
  chosen: boolean;
  /** Null outside "Auswählen". */
  picked: boolean | null;
  /** The mail stands beside the list: no row points to another page. */
  split: boolean;
  actions: RowActions;
}

/**
 * A mail as Mail lists it: who wrote (the recipients in Gesendet and Entwürfe) with the time at the end of that line, the subject
 * under it in the text's colour, then one muted line with what is up with it and its first words. Unread: a dot in front, name
 * and subject in semibold; read: no dot, the regular weight. The line for the first words keeps its place while they load, or
 * every row would jump under the student's finger.
 */
export const MailRow = memo(function MailRow({ mail, today, grouped, chosen, picked, split, actions }: MailRowProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const preview = usePreview(mail);
  const states = mailStates(mail, true);
  const person = rowPerson(mail.folder, mail.from, mail.to);
  const subject = mail.subject || NO_SUBJECT;
  const dot = {
    // The dot stands on the name's line (19 pt, scaled with the text), not in the middle of the row.
    marginTop: ((19 - DOT) / 2) * Math.min(fontScale, 2),
    backgroundColor: mail.seen ? "transparent" : colors.info,
  };
  const received = mail.folder !== "sent" && mail.folder !== "drafts";
  const seenAction: SwipeAction = {
    label: mail.seen ? "Ungelesen" : "Gelesen",
    icon: mail.seen ? "envelope.badge" : "envelope.open",
    onSwipe: () => actions.setSeen(mail, !mail.seen),
  };
  // Out of the trash there is only the way back: nothing is erased for good.
  const removeAction: SwipeAction = {
    ...(mail.folder === "trash"
      ? { label: "Zurückholen", icon: "tray" }
      : { label: "Löschen", icon: "trash", destructive: true }),
    leaves: true,
    onSwipe: () => actions.remove(mail),
  };
  const row = (
    <DenseRow
      title={person}
      seen={mail.seen}
      aside={grouped ? groupedTime(mail.receivedAt, today) : listTime(mail.receivedAt, today)}
      leading={<View style={[styles.dot, dot]} />}
      below={
        <>
          <Txt
            variant="denseTitle"
            weight={mail.seen ? "regular" : undefined}
            numberOfLines={fontScale > LARGE_TEXT ? undefined : 2}
          >
            {subject}
          </Txt>
          {states.length || preview !== "" ? (
            // A blank keeps the line's height until the words are there.
            <MailStates states={states} after={preview ?? "\u00a0"} lines={preview === "" ? undefined : 1} />
          ) : null}
        </>
      }
      inline
      selected={chosen || picked === true}
      end={
        picked !== null
          ? { kind: "select", checked: picked, onToggle: () => actions.toggle(mail) }
          : split
            ? undefined
            : { kind: "chevron" }
      }
      onPress={() => (picked === null ? actions.open(mail) : actions.toggle(mail))}
      onLongPress={() => (picked === null ? actions.menu(mail) : actions.toggle(mail))}
      actions={
        picked === null
          ? [
              ...(received ? [{ name: "seen", label: seenAction.label, run: seenAction.onSwipe }] : []),
              { name: "delete", label: removeAction.label, run: removeAction.onSwipe },
              { name: "menu", label: "Weitere Aktionen", run: () => actions.menu(mail) },
            ]
          : undefined
      }
      accessibilityLabel={[mail.seen ? null : "Ungelesen", person, subject, listTime(mail.receivedAt, today), ...states]
        .filter(Boolean)
        .join(", ")}
    />
  );
  if (picked !== null) return row;
  // By mouse a row has its menu on the right button; a drag would only select its text.
  if (desktopScreens()) return <View {...rightClick(() => actions.menu(mail))}>{row}</View>;
  return (
    <SwipeRow right={received ? seenAction : undefined} left={removeAction}>
      {row}
    </SwipeRow>
  );
});

/** React Native has no right click; react-native-web hands it to the page as it is. */
const rightClick = (open: () => void): object =>
  Platform.OS === "web"
    ? {
        onContextMenu: (event: { preventDefault: () => void }) => {
          event.preventDefault();
          open();
        },
      }
    : {};

/** "Prüfungsamt, Prüfungsanmeldung: Fristen": the title of a mail's menu. */
export const rowTitle = (mail: MailSummary): string =>
  joinParts(rowPerson(mail.folder, mail.from, mail.to), mail.subject || NO_SUBJECT);

const DOT = 9;
/** From here on two lines hold too little of a subject to tell two mails apart. */
const LARGE_TEXT = 1.4;

const styles = StyleSheet.create({
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignSelf: "flex-start", marginRight: -SPACE.xs },
});
