import type { Mailbox, MailFailure, MailFilter, MailFolder, MailMessage, MailSummary } from "@studium-autopilot/uni";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  Button,
  EmptyState,
  LockCard,
  type PageAction,
  Screen,
  showActionSheet,
  SPACE,
  Txt,
  useLayout,
} from "../../ui";
import { Attachments, useAttachmentFiles } from "./MailAttachments";
import { MailBody } from "./MailBody";
import { MailConversation } from "./MailConversation";
import { failureText } from "./mailFailureText";
import { MailHead } from "./MailHead";
import { useMailKeys } from "./mailKeys";
import { mailMeasure, mailTextColumn } from "./mailLayout";
import { openMailLink } from "./mailLink";
import { neighbours } from "./mailLists";
import { MailPictures } from "./MailPictures";
import { splitPictures } from "./pictureLoads";
import { knownMail, openedMail, openMail, rememberOpened } from "./mailSession";
import { useMailStore } from "./mailStore";
import { NO_SUBJECT } from "./mailText";
import { TurnLine } from "./TurnLine";
import { useMailActions } from "./useMailActions";
import { answerMail, editDraft } from "./useRowActions";

export interface MailPageProps {
  mailbox: Mailbox;
  folder: MailFolder;
  /** 0 for a link that names no mail. */
  uid: number;
  /** The list's filter: the mails before and after this one are the list's. */
  filter: MailFilter | null;
  /** On its own: a chevron leads back to the list. Beside the list there is none. */
  back: boolean;
  onClose: () => void;
  /** Another mail in this one's place. */
  onTurn: (mail: MailSummary) => void;
  /** A mail this one leads to (its conversation), with the way back to this one where the page has one. */
  onOpen: (mail: MailSummary) => void;
  onSearch: (address: string) => void;
}

/**
 * One mail: who and when, the text with its pictures, the attachments, the rest of its conversation; a page of its own on a
 * phone, beside the list on an iPad. Opening it marks it read on the server, as a mail program does. Antworten and Löschen stand
 * in the head, the rest under "Mehr". A deleted, moved or unread mail closes: open, it would be read again. On a page of its own
 * the mails before and after it are one press away. An attachment opens in the system preview; its copy in the cache goes when
 * this page closes.
 */
export function MailPage(props: MailPageProps) {
  const { mailbox, folder, uid, filter, back, onClose, onTurn, onOpen, onSearch } = props;
  // A mail opened a moment ago shows at once (an iPad window made narrower or wider draws this page anew) and is read again.
  const [message, setMessage] = useState<MailMessage | null>(() => openedMail(mailbox, folder, uid));
  const [failure, setFailure] = useState<MailFailure | null>(null);
  const [asked, setAsked] = useState(0);
  /** What "Noch einmal" was pressed for. */
  const failed = useRef<MailFailure | null>(null);
  // Flagged in the list beside this page, the mail is flagged here too: where a list has it, the list's word counts.
  const flagged = useMailStore(() => knownMail(mailbox, { folder, uid })?.flagged ?? null);
  const opened = message && { ...message.summary, flagged: flagged ?? message.summary.flagged };
  const summary = opened ?? knownMail(mailbox, { folder, uid });
  /** The parts of pictures that couldn't be shown in the text. */
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  const files = useAttachmentFiles(mailbox, message);
  const mailActions = useMailActions(mailbox);
  const newer = useMailStore(() => neighbours({ folder, uid }, filter).newer);
  const older = useMailStore(() => neighbours({ folder, uid }, filter).older);

  useEffect(() => {
    if (uid <= 0) return;
    let current = true;
    void openMail(mailbox, folder, uid, failed.current)
      .catch((): MailFailure => ({ kind: "unavailable", error: null }))
      .then((result) => {
        if (!current) return;
        failed.current = null;
        if (result.kind !== "ok") return setFailure(result);
        setFailure(null);
        setMessage(result.value);
      });
    return () => {
      current = false;
    };
  }, [mailbox, folder, uid, asked]);

  // What is shown already stays when reading it again fails, unless the mail is gone.
  const problem = failure && (!message || failure.kind === "not-found") ? failure : null;
  const mail = problem ? null : opened;
  const drafts = folder === "drafts";
  const written = drafts || folder === "sent";
  const trash = folder === "trash";
  const many = message ? message.summary.to.length + message.cc.length > 1 : false;

  const setFlagged = (on: boolean) => {
    if (!message || !mail) return;
    const show = (now: boolean) => {
      const next = { ...message, summary: { ...message.summary, flagged: now } };
      setMessage(next);
      rememberOpened(mailbox, next);
    };
    show(on);
    void mailActions.mark([mail], "flagged", on).then((done) => done || show(!on));
  };
  const reply = (modus: "antworten" | "allen" | "weiterleiten") => mail && answerMail(mail, modus);
  const markUnread = () => {
    if (!mail) return;
    onClose();
    // The page read it: what the server has now is a read mail, whatever the list said when it was opened.
    void mailActions.mark([{ ...mail, seen: true }], "seen", false);
  };
  const remove = () => {
    if (!mail) return;
    onClose();
    void (trash ? mailActions.move([mail], "inbox") : mailActions.remove([mail]));
  };
  const more = () => {
    if (!mail || !message) return;
    const { unsubscribe } = message;
    const entries: [string, () => void][] = [
      ...(many ? [["Allen antworten", () => reply("allen")] as [string, () => void]] : []),
      ["Weiterleiten", () => reply("weiterleiten")],
      ...(written ? [] : [["Als ungelesen markieren", markUnread] as [string, () => void]]),
      [mail.flagged ? "Markierung entfernen" : "Markieren", () => setFlagged(!mail.flagged)],
      ["Verschieben …", () => mailActions.moveSomewhere([mail], onClose)],
      ...(unsubscribe ? [["Newsletter abbestellen", () => openMailLink(unsubscribe)] as [string, () => void]] : []),
    ];
    showActionSheet(
      { options: [...entries.map(([label]) => label), "Abbrechen"], cancelButtonIndex: entries.length },
      (index) => entries[index]?.[1](),
    );
  };
  useMailKeys({
    older: older ? () => onTurn(older) : undefined,
    newer: newer ? () => onTurn(newer) : undefined,
    ...(mail
      ? {
          reply: drafts ? () => editDraft(mail) : () => reply("antworten"),
          replyAll: drafts ? undefined : () => reply(many ? "allen" : "antworten"),
          forward: drafts ? undefined : () => reply("weiterleiten"),
          unread: written ? undefined : markUnread,
          delete: trash ? undefined : remove,
        }
      : {}),
  });

  const actions: PageAction[] = !mail
    ? []
    : [
        drafts
          ? { icon: "square.and.pencil", label: "Bearbeiten", onPress: () => editDraft(mail) }
          : { icon: "arrowshape.turn.up.left", label: "Antworten", onPress: () => reply("antworten") },
        trash
          ? { icon: "tray", label: "In den Eingang zurückholen", onPress: remove }
          : { icon: "trash", label: "Löschen", onPress: remove },
        ...(drafts ? [] : [{ icon: "ellipsis.circle" as const, label: "Mehr", onPress: more }]),
      ];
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
    <MailHead summary={summary} cc={message?.cc ?? []} bcc={message?.bcc ?? []} onSearch={onSearch} />
  ) : null;
  const sentence = problem ? failureText(problem) : null;
  const { pictures, files: attached } = splitPictures(message?.attachments ?? [], missing);
  const body = problem ? (
    sentence ? (
      <>
        <Txt tone="warn">{sentence}</Txt>
        {problem.kind === "not-found" ? null : (
          <Button
            label="Noch einmal"
            small
            style={styles.start}
            onPress={() => {
              failed.current = problem;
              setAsked((n) => n + 1);
            }}
          />
        )}
      </>
    ) : (
      <LockCard title="Uni-Postfach" text="" lock="refused" />
    )
  ) : message ? (
    <>
      <MailBody blocks={message.blocks} />
      {message.truncated ? (
        <Txt variant="meta" tone="muted">
          Die Mail ist sehr lang. Hier steht nur ihr Anfang.
        </Txt>
      ) : null}
      {pictures.length ? (
        <MailPictures
          mailbox={mailbox}
          message={message}
          pictures={pictures}
          onOpen={(picture) => void files.open(picture)}
          onMissing={({ part }) => setMissing((parts) => new Set([...parts, part]))}
        />
      ) : null}
    </>
  ) : (
    <Txt tone="muted">Lädt …</Txt>
  );
  const attachments = mail ? <Attachments attachments={attached} files={files} /> : null;
  const conversation =
    mail && message && !drafts ? <MailConversation mailbox={mailbox} message={message} onOpen={onOpen} /> : null;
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
          <View style={styles.side}>
            {attachments}
            {conversation}
          </View>
        </View>
      </Screen>
    );
  }
  return (
    <Screen head={head} gap={SPACE.l}>
      {lines}
      <View style={[styles.body, { maxWidth: mailMeasure(fontScale) }]}>{body}</View>
      {attachments}
      {/* Before the conversation, which comes a moment later: a button must not move away from under a finger. */}
      {back ? <TurnLine newer={newer} older={older} onTurn={onTurn} /> : null}
      {conversation}
    </Screen>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", alignItems: "flex-start" },
  side: { flex: 1, minWidth: 0, gap: SPACE.l },
  body: { gap: SPACE.l },
  start: { alignSelf: "flex-start" },
});
