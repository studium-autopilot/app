import type { Mailbox, MailAttachment, MailMessage } from "@studium-autopilot/uni";
import { useEffect, useRef, useState } from "react";
import { desktopScreens } from "../../native/desktopPlatform";
import { openDocument } from "../../platform/openDocument";
import { useActions } from "../../state/store";
import { DenseRow, RowGroup, useToast } from "../../ui";
import { failureText } from "./mailFailureText";
import { touch } from "./mailSession";
import { attachmentGoneText, attachmentMeta } from "./mailText";

export type CachedFiles = Map<string, { path: string; uri: string }>;

/** The page's attachment files in the cache, deleted when the page closes; not when the rows move to another column (rotation). */
export function useCachedFiles(): CachedFiles {
  const actions = useActions();
  const [files] = useState<CachedFiles>(() => new Map());
  useEffect(
    () => () => void actions.mail.clearMailAttachments([...files.values()].map((f) => f.path)),
    [actions, files],
  );
  return files;
}

/** Attachment rows: a tap fetches the file once into the cache and opens it. */
export function Attachments({
  mailbox,
  message,
  cached,
}: {
  mailbox: Mailbox;
  message: MailMessage;
  cached: CachedFiles;
}) {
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
        if (result.kind !== "ok")
          return mounted.current
            ? toast({ text: failureText(result) ?? "Die Uni hat deinen Uni-Login abgelehnt." })
            : undefined;
        file = await actions.mail.cacheMailAttachment(attachment.fileName, result.value);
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
          meta={
            busy === attachment.part
              ? "lädt …"
              : attachmentMeta(attachment.fileName, attachment.mimeType, attachment.encodedSize)
          }
          end={{ kind: "chevron" }}
          onPress={() => void open(attachment)}
        />
      ))}
    </RowGroup>
  );
}
