import type { Mailbox, MailMessage, MailSummary } from "@studium-autopilot/uni";
import { useEffect, useRef, useState } from "react";
import { DenseRow, RowGroup, Txt } from "../../ui";
import { useNow } from "../model/useNow";
import { loadPreviews, usePreview } from "./mailPreviews";
import { isCurrent, touch } from "./mailSession";
import { listTime, rowPerson } from "./mailText";

/** The student first reads: leafing through mails asks for no conversation. */
const WAIT_MS = 700;
const ANSWER = /^\s*(?:re|aw|antw|fwd?|wg)\s*(?:\[\d+\])?:/i;

/** Whether the mail looks like part of a conversation; asking costs the server a search in two folders. */
const mayHaveMore = (message: MailMessage): boolean =>
  message.references.length > 0 ||
  message.inReplyTo !== null ||
  message.summary.answered ||
  message.summary.folder === "sent" ||
  ANSWER.test(message.summary.subject);

/** The other mails of the conversation, from Eingang and Gesendet, oldest first; nothing until there are any. */
export function MailConversation({
  mailbox,
  message,
  onOpen,
}: {
  mailbox: Mailbox;
  message: MailMessage;
  onOpen: (mail: MailSummary) => void;
}) {
  const { today } = useNow();
  const [mails, setMails] = useState<readonly MailSummary[]>([]);
  const { folder, uid } = message.summary;
  // The same mail read again belongs to the same conversation: only another mail asks anew.
  const latest = useRef(message);
  latest.current = message;
  useEffect(() => {
    if (!mayHaveMore(latest.current)) return;
    let current = true;
    const timer = setTimeout(async () => {
      touch(mailbox);
      const result = await mailbox.conversation(latest.current).catch(() => null);
      if (!current || !isCurrent(mailbox) || result?.kind !== "ok") return;
      setMails(result.value);
      void loadPreviews(mailbox, result.value);
    }, WAIT_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [mailbox, folder, uid]);
  if (!mails.length) return null;
  return (
    <RowGroup label="Unterhaltung">
      {mails.map((mail) => (
        <Line key={`${mail.folder}:${mail.uid}`} mail={mail} today={today} onOpen={onOpen} />
      ))}
    </RowGroup>
  );
}

function Line({ mail, today, onOpen }: { mail: MailSummary; today: string; onOpen: (mail: MailSummary) => void }) {
  const words = usePreview(mail);
  return (
    <DenseRow
      title={rowPerson(mail.folder, mail.from, mail.to)}
      seen={mail.seen}
      aside={listTime(mail.receivedAt, today)}
      below={
        words === "" ? undefined : (
          <Txt variant="meta" tone="muted" numberOfLines={1}>
            {words ?? " "}
          </Txt>
        )
      }
      end={{ kind: "chevron" }}
      onPress={() => onOpen(mail)}
    />
  );
}
