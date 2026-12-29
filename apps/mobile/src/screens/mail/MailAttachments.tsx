import type { Mailbox, MailAttachment, MailMessage } from "@studium-autopilot/uni";
import { useEffect, useRef, useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { openDocument, shareDocuments } from "../../platform/openDocument";
import { useActions } from "../../state/store";
import { Button, DenseRow, RowGroup, showActionSheet, useToast } from "../../ui";
import { failureText } from "./mailFailureText";
import { touch } from "./mailSession";
import { attachmentGoneText, attachmentMeta } from "./mailText";

type CachedFiles = Map<string, { path: string; uri: string }>;

export type AttachmentFiles = ReturnType<typeof useAttachmentFiles>;

/**
 * The open mail's attachments as files: each is fetched once into the cache, then opened or shared from there. They go when the
 * page closes; not when the rows move to another column (rotation).
 */
export function useAttachmentFiles(mailbox: Mailbox, message: MailMessage | null) {
  const actions = useActions();
  const toast = useToast();
  const [cached] = useState<CachedFiles>(() => new Map());
  /** The part that loads now. */
  const [busy, setBusy] = useState<string | null>(null);
  const loading = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void actions.mail.clearMailAttachments([...cached.values()].map((file) => file.path));
    };
  }, [actions, cached]);

  /** Null when it didn't come (the student was told) or the page closed meanwhile. */
  const fetchFile = async (attachment: MailAttachment) => {
    const known = cached.get(attachment.part);
    if (known || !message) return known ?? null;
    setBusy(attachment.part);
    touch(mailbox);
    const result = await mailbox.attachment(message.summary.folder, message.summary.uid, attachment.part);
    if (result.kind !== "ok") {
      if (mounted.current) toast({ text: failureText(result) ?? "Die Uni hat deinen Uni-Login abgelehnt." });
      return null;
    }
    const file = await actions.mail.cacheMailAttachment(attachment.fileName, result.value);
    if (!mounted.current) {
      // The page closed while it loaded: its files are gone already, this one follows; nothing opens over another screen.
      void actions.mail.clearMailAttachments([file.path]);
      return null;
    }
    cached.set(attachment.part, file);
    return file;
  };
  /** One thing at a time: a second tap while an attachment loads would fetch it twice. */
  const alone = async (work: () => Promise<void>) => {
    if (loading.current) return;
    loading.current = true;
    try {
      await work();
    } catch {
      if (mounted.current) toast({ text: "Der Anhang ließ sich nicht laden." });
    } finally {
      loading.current = false;
      if (mounted.current) setBusy(null);
    }
  };

  return {
    busy,
    open: (attachment: MailAttachment) =>
      alone(async () => {
        const file = await fetchFile(attachment);
        if (!file) return;
        setBusy(null);
        const opened = await openDocument(file.uri);
        if (opened === "unsupported") toast({ text: "Diese Datei lässt sich hier nicht öffnen." });
        if (opened === "missing") {
          // iOS may clear the cache while the mail is open: the next tap loads the attachment again.
          cached.delete(attachment.part);
          toast({ text: attachmentGoneText(desktopScreens()) });
        }
      }),
    share: (attachments: readonly MailAttachment[]) =>
      alone(async () => {
        const uris: string[] = [];
        for (const attachment of attachments) {
          const file = await fetchFile(attachment);
          if (!file) return;
          uris.push(file.uri);
        }
        setBusy(null);
        await shareDocuments(uris);
      }),
  };
}

/** Attachment rows: a tap opens the file, a long press shares it ("In Dateien sichern" among others); several also go together. */
export function Attachments({
  attachments,
  files,
}: {
  attachments: readonly MailAttachment[];
  files: AttachmentFiles;
}) {
  if (!attachments.length) return null;
  const menu = (attachment: MailAttachment) =>
    showActionSheet(
      { title: attachment.fileName, options: ["Öffnen", "Teilen", "Abbrechen"], cancelButtonIndex: 2 },
      (index) => {
        if (index === 0) void files.open(attachment);
        if (index === 1) void files.share([attachment]);
      },
    );
  return (
    <RowGroup
      label="Anhänge"
      framed={false}
      accessory={
        <Button
          label={attachments.length > 1 ? "Alle teilen" : "Teilen"}
          variant="quiet"
          small
          flush="trailing"
          disabled={files.busy !== null}
          onPress={() => void files.share(attachments)}
        />
      }
    >
      {attachments.map((attachment) => (
        <DenseRow
          key={attachment.part}
          title={attachment.fileName}
          meta={
            files.busy === attachment.part
              ? "lädt …"
              : attachmentMeta(attachment.fileName, attachment.mimeType, attachment.encodedSize)
          }
          end={{ kind: "chevron" }}
          onPress={() => void files.open(attachment)}
          onLongPress={() => menu(attachment)}
        />
      ))}
    </RowGroup>
  );
}
