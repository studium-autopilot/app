import type { MailAddress, Mailbox, MailAttachment, MailFailure, MailFolder, MailMessage } from "@studium-autopilot/uni";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { useActions } from "../../state/store";
import { DenseRow } from "../../ui/DenseRow";
import { EmptyState } from "../../ui/EmptyState";
import { LockCard } from "../../ui/LockCard";
import type { PageAction } from "../../ui/PageHead";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { openDocument } from "../../ui/openDocument";
import { useToast } from "../../ui/Toast";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { MailBody } from "./MailBody";
import { mailTextColumn } from "./mailLayout";
import { knownMail, markSeen, rememberOpened, touch } from "./mailSession";
import { NO_SUBJECT, addressField, attachmentGoneText, attachmentMeta, failureText, mailTime, personOf } from "./mailText";
import { useMailAccess } from "./useMailAccess";

const FOLDERS: readonly MailFolder[] = ["inbox", "sent", "drafts"];

/**
 * One mail on its own page (pushed from the Postfach; no split view): who and when, the text, the attachments. Opening it marks it
 * read on the server, as a mail program does. Antworten, Allen antworten and Weiterleiten open the new-mail sheet. An attachment
 * opens in the system preview, whose share button reaches "In Dateien sichern" and other apps; its copy in the cache goes when
 * this page closes.
 */
export function MailScreen() {
  const params = useLocalSearchParams<{ uid: string; ordner?: string }>();
  const folder: MailFolder = FOLDERS.find((f) => f === params.ordner) ?? "inbox";
  const uid = Number(params.uid);
  // A link with no mail number names no mail: it says so instead of loading for good.
  const valid = Number.isInteger(uid) && uid > 0;
  const access = useMailAccess();
  const mailbox = access?.kind === "ready" ? access.mailbox : null;
  const [message, setMessage] = useState<MailMessage | null>(null);
  const [failure, setFailure] = useState<MailFailure | null>(null);
  const summary = message?.summary ?? knownMail(mailbox, folder, uid);
  const files = useCachedFiles();

  useEffect(() => {
    if (!mailbox || !Number.isInteger(uid) || uid <= 0) return;
    let current = true;
    touch(mailbox);
    void mailbox.open(folder, uid).then((result) => {
      if (!current) return;
      if (result.kind !== "ok") return setFailure(result);
      setMessage(result.value);
      rememberOpened(mailbox, result.value);
      if (folder === "inbox") markSeen(folder, uid);
    });
    return () => {
      current = false;
    };
  }, [mailbox, folder, uid]);

  const reply = (modus: "antworten" | "allen" | "weiterleiten") => router.push({ pathname: "/mail-neu", params: { modus, ordner: folder, uid: String(uid) } });
  const actions: PageAction[] =
    message && folder !== "drafts"
      ? [
          { icon: "arrowshape.turn.up.left", label: "Antworten", onPress: () => reply("antworten") },
          ...(message.summary.to.length + message.cc.length > 1 ? [{ icon: "arrowshape.turn.up.left.2" as const, label: "Allen antworten", onPress: () => reply("allen") }] : []),
          { icon: "arrowshape.turn.up.right", label: "Weiterleiten", onPress: () => reply("weiterleiten") },
        ]
      : [];
  // The subject in the pages' title size, wrapping where it is long: one title size per device.
  const head = { title: summary ? summary.subject || NO_SUBJECT : "Mail", back: true, actions, selectable: true };
  const { width, margin, gap } = useLayout();
  const { fontScale } = useWindowDimensions();

  if (access && access.kind !== "ready") {
    return (
      <Screen head={head}>
        <LockCard title="Uni-Postfach" text="Mit deinem Uni-Login liest und schreibst du hier deine Uni-Mails." lock={access.kind === "refused" ? "refused" : "none"} />
      </Screen>
    );
  }
  if (!valid) {
    return (
      <Screen head={head}>
        <EmptyState text="Diese Mail gibt es nicht mehr." />
      </Screen>
    );
  }
  const problem = failure ? failureText(failure) : null;
  const lines = summary ? <MailHead from={summary.from} to={summary.to} cc={message?.cc ?? []} receivedAt={summary.receivedAt} /> : null;
  const body = failure ? (
    problem ? (
      <Txt tone="warn">{problem}</Txt>
    ) : (
      <LockCard title="Uni-Postfach" text="" lock="refused" />
    )
  ) : message ? (
    <MailBody blocks={message.blocks} />
  ) : (
    <Txt tone="muted">Lädt …</Txt>
  );
  const attachments = message?.attachments.length && mailbox ? <Attachments mailbox={mailbox} message={message} cached={files} /> : null;
  const column = mailTextColumn(width - 2 * margin, gap, fontScale);
  if (column !== null) {
    // A wide iPad: who and when over the text in lines that read, the attachments in the column beside them.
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
      {body}
      {attachments}
    </Screen>
  );
}

/**
 * Who wrote, first, as Mail and Outlook lead (review o4: beside the text the sender was read after it): the sender's name in the
 * rows' title weight with the time at the line's end, the address under it, then An and Kopie; a hairline closes it.
 */
function MailHead({ from, to, cc, receivedAt }: { from: MailAddress | null; to: readonly MailAddress[]; cc: readonly MailAddress[]; receivedAt: number }) {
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
    </View>
  );
}

function HeadLine({ label, text }: { label: string; text: string }) {
  return (
    <Txt variant="meta" tone="muted" selectable>
      <Txt variant="meta" style={styles.label}>
        {`${label} `}
      </Txt>
      {text}
    </Txt>
  );
}

type CachedFiles = Map<string, { path: string; uri: string }>;

/** The page's attachment files in the cache, deleted when the page closes; not when the rows move to another column (rotation). */
function useCachedFiles(): CachedFiles {
  const actions = useActions();
  const [files] = useState<CachedFiles>(() => new Map());
  useEffect(() => () => void actions.clearMailAttachments([...files.values()].map((f) => f.path)), [actions, files]);
  return files;
}

/** Attachment rows: a tap fetches the file once into the cache and opens it. */
function Attachments({ mailbox, message, cached }: { mailbox: Mailbox; message: MailMessage; cached: CachedFiles }) {
  const actions = useActions();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const loading = useRef(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const open = async (attachment: MailAttachment) => {
    // One attachment at a time: a second tap while one loads would fetch it twice.
    if (loading.current) return;
    loading.current = true;
    let file = cached.get(attachment.part);
    try {
      if (!file) {
        setBusy(attachment.part);
        touch(mailbox);
        const result = await mailbox.attachment(message.summary.folder, message.summary.uid, attachment.part);
        if (result.kind !== "ok") return mounted.current ? toast({ text: failureText(result) ?? "Die Uni hat deinen Uni-Login abgelehnt." }) : undefined;
        file = await actions.cacheMailAttachment(attachment.fileName, result.value);
        cached.set(attachment.part, file);
      }
    } finally {
      loading.current = false;
      if (mounted.current) setBusy(null);
    }
    // The page closed while it loaded: its cache goes with it, nothing opens over another screen.
    if (!file || !mounted.current) return;
    const opened = await openDocument(file.uri);
    if (opened === "unsupported") toast({ text: "Diese Datei lässt sich hier nicht öffnen." });
    if (opened === "missing") {
      // iOS may clear the cache while the mail is open: the next tap loads the attachment again.
      cached.delete(attachment.part);
      toast({ text: attachmentGoneText(desktopScreens()) });
    }
  };

  return (
    <RowGroup label="Anhänge" framed={false}>
      {message.attachments.map((attachment) => (
        <DenseRow
          key={attachment.part}
          title={attachment.fileName}
          meta={busy === attachment.part ? "lädt …" : attachmentMeta(attachment.fileName, attachment.mimeType, attachment.encodedSize)}
          end={{ kind: "chevron" }}
          onPress={() => void open(attachment)}
        />
      ))}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", alignItems: "flex-start" },
  side: { flex: 1, minWidth: 0, gap: SPACE.l },
  head: { gap: 2, paddingBottom: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth },
  // The time beside the name where both fit, else under it.
  fromLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: SPACE.m, marginBottom: 2 },
  from: { flexShrink: 1 },
  label: { fontWeight: "600" },
});
