import type { Mailbox, MailFailure, MailFolder, MailMessage } from "@studium-autopilot/uni";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { EmptyState, LockCard, type PageAction, Screen, showActionSheet, SPACE, Txt, useLayout } from "../../ui";
import { Attachments, useCachedFiles } from "./MailAttachments";
import { MailBody } from "./MailBody";
import { failureText } from "./mailFailureText";
import { MailHead } from "./MailHead";
import { mailMeasure, mailTextColumn } from "./mailLayout";
import { knownMail, mailGone, markSeen, openedMail, rememberOpened, touch } from "./mailSession";
import { NO_SUBJECT } from "./mailText";
import { useMailActions } from "./useMailActions";

/**
 * One mail: who and when, the text, the attachments; a page of its own on a phone, beside the list on an iPad. Opening it marks
 * it read on the server, as a mail program does. Antworten and Löschen stand in the head, the rest under "Mehr". A deleted or
 * unread mail closes: open, it would be read again. An attachment opens in the system preview, whose share button reaches "In
 * Dateien sichern" and other apps; its copy in the cache goes when this page closes.
 */
export function MailPage({
  mailbox,
  folder,
  uid,
  back,
  onClose,
}: {
  mailbox: Mailbox;
  folder: MailFolder;
  /** 0 for a link that names no mail. */
  uid: number;
  /** On its own: a chevron leads back to the list. Beside the list there is none. */
  back: boolean;
  onClose: () => void;
}) {
  // A mail opened a moment ago shows at once (an iPad window made narrower or wider draws this page anew) and is read again.
  const [message, setMessage] = useState<MailMessage | null>(() => openedMail(mailbox, folder, uid));
  const [failure, setFailure] = useState<MailFailure | null>(null);
  const summary = message?.summary ?? knownMail(mailbox, folder, uid);
  const files = useCachedFiles();
  const mailActions = useMailActions(mailbox, onClose);

  useEffect(() => {
    if (uid <= 0) return;
    let current = true;
    touch(mailbox);
    void mailbox.open(folder, uid).then((result) => {
      if (result.kind === "not-found") mailGone({ folder, uid });
      if (!current) return;
      if (result.kind !== "ok") return setFailure(result);
      setMessage(result.value);
      rememberOpened(mailbox, result.value);
      if (folder === "inbox") markSeen({ folder, uid });
    });
    return () => {
      current = false;
    };
  }, [mailbox, folder, uid]);

  // What is shown already stays when reading it again fails, unless the mail is gone.
  const problem = failure && (!message || failure.kind === "not-found") ? failure : null;
  const reply = (modus: "antworten" | "allen" | "weiterleiten") =>
    router.push({ pathname: "/mail-neu", params: { modus, ordner: folder, uid: String(uid) } });
  const setFlagged = (flagged: boolean) => {
    if (!message) return;
    const show = (on: boolean) => {
      const next = { ...message, summary: { ...message.summary, flagged: on } };
      setMessage(next);
      rememberOpened(mailbox, next);
    };
    show(flagged);
    void mailActions.setFlagged(message.summary, flagged).then((done) => done || show(!flagged));
  };
  const more = () => {
    if (!message) return;
    const { flagged } = message.summary;
    const entries: [string, () => void][] = [
      ...(message.summary.to.length + message.cc.length > 1
        ? [["Allen antworten", () => reply("allen")] as [string, () => void]]
        : []),
      ["Weiterleiten", () => reply("weiterleiten")],
      ...(folder === "inbox"
        ? [["Als ungelesen markieren", () => mailActions.markUnread(message.summary)] as [string, () => void]]
        : []),
      [flagged ? "Markierung entfernen" : "Markieren", () => setFlagged(!flagged)],
    ];
    showActionSheet(
      { options: [...entries.map(([label]) => label), "Abbrechen"], cancelButtonIndex: entries.length },
      (index) => entries[index]?.[1](),
    );
  };
  const drafts = folder === "drafts";
  const actions: PageAction[] =
    message && !problem
      ? [
          ...(drafts
            ? []
            : [
                {
                  icon: "arrowshape.turn.up.left" as const,
                  label: "Antworten",
                  onPress: () => reply("antworten"),
                },
              ]),
          { icon: "trash", label: "Löschen", onPress: () => mailActions.remove(message.summary) },
          ...(drafts ? [] : [{ icon: "ellipsis.circle" as const, label: "Mehr", onPress: more }]),
        ]
      : [];
  // The subject in the pages' title size, wrapping where it is long: one title size per device.
  const title = summary ? summary.subject || NO_SUBJECT : "Mail";
  const head = { title, back, onBack: onClose, actions, selectable: true };
  const { width, margin, gap } = useLayout();
  const { fontScale } = useWindowDimensions();

  if (uid <= 0) {
    return (
      <Screen head={head}>
        <EmptyState text="Diese Mail gibt es nicht mehr." />
      </Screen>
    );
  }
  const lines = summary ? (
    <MailHead
      from={summary.from}
      to={summary.to}
      cc={message?.cc ?? []}
      receivedAt={summary.receivedAt}
      flagged={summary.flagged}
    />
  ) : null;
  const sentence = problem ? failureText(problem) : null;
  const body = problem ? (
    sentence ? (
      <Txt tone="warn">{sentence}</Txt>
    ) : (
      <LockCard title="Uni-Postfach" text="" lock="refused" />
    )
  ) : message ? (
    <MailBody blocks={message.blocks} />
  ) : (
    <Txt tone="muted">Lädt …</Txt>
  );
  const attachments =
    message?.attachments.length && !problem ? <Attachments mailbox={mailbox} message={message} cached={files} /> : null;
  const column = mailTextColumn(width - 2 * margin, gap, fontScale);
  if (column !== null) {
    // A wide window: who and when over the text in lines that read, the attachments in the column beside them.
    return (
      <Screen head={head}>
        <View style={[styles.columns, { gap }]}>
          <View style={{ width: column, gap: SPACE.l }}>
            {lines}
            {body}
          </View>
          <View style={styles.side}>{attachments}</View>
        </View>
      </Screen>
    );
  }
  return (
    <Screen head={head} gap={SPACE.l}>
      {lines}
      <View style={{ maxWidth: mailMeasure(fontScale) }}>{body}</View>
      {attachments}
    </Screen>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", alignItems: "flex-start" },
  side: { flex: 1, minWidth: 0, gap: SPACE.l },
});
