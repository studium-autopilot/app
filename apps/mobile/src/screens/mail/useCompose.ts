import {
  parseAddressList,
  type Mailbox,
  type MailFailure,
  type MailMessage,
  type OutgoingAttachment,
} from "@studium-autopilot/uni";
import { useEffect, useRef, useState } from "react";
import { useActions } from "../../state/store";
import { fileSize, useToast } from "../../ui";
import {
  changed,
  fileSizeOf,
  senderChanged,
  threadOf,
  withFiles,
  withoutFile,
  type ComposeFields,
  type ComposeFile,
  type ComposeMode,
} from "./composeFields";
import { markMails, moveMails } from "./mailChanges";
import { attachmentLostText, draftFailureText, OTHER_ACCOUNT_TEXT, sendFailureText } from "./mailFailureText";
import { outdated, replaceMail } from "./mailLists";
import { forgetOpened, sentChanged, touch } from "./mailSession";
import { addressField } from "./mailText";

/** What a mail may carry in attachments, read into memory: well under the server's 60 MB once base64 adds a third. */
export const ATTACHMENTS_MAX_BYTES = 25_000_000;

export type RecipientKey = "to" | "cc" | "bcc";

const withoutText = (typed: readonly string[]) =>
  `In Entwürfe gesichert, ohne ${typed.map((one) => `„${one}“`).join(", ")}: ${typed.length > 1 ? "Das sind keine Mail-Adressen" : "Das ist keine Mail-Adresse"}.`;
const notAddresses = (typed: readonly string[]) => `Das ist keine Mail-Adresse: ${typed.join(", ")}.`;

/**
 * The state of the sheet for a new mail and what its buttons do. A mail that didn't go out leaves everything typed where it is.
 * What follows a sent mail (the original marked as answered, its draft into the trash) happens behind the closed sheet: it must
 * neither hold the student up nor read as if the mail hadn't been sent.
 */
export function useCompose(start: {
  mailbox: Mailbox;
  otherAccount: boolean;
  mode: ComposeMode;
  original: MailMessage | null;
  fields: ComposeFields;
  from: string | null;
}) {
  const { mailbox, otherAccount, mode, original } = start;
  const actions = useActions();
  const toast = useToast();
  const [initial, setInitial] = useState(start.fields);
  const [fields, setFields] = useState(start.fields);
  const [from, setFrom] = useState(start.from ?? "");
  /** The address the app filled in. */
  const [filledFrom, setFilledFrom] = useState(start.from ?? "");
  /** Null while the sent mails are asked for the address. */
  const [fromKnown, setFromKnown] = useState<boolean | null>(start.from ? true : null);
  const [problem, setProblem] = useState<string | null>(null);
  const [working, setWorking] = useState<"sending" | "saving" | null>(null);
  /** The mail is out or kept: the sheet may close without asking. */
  const [done, setDone] = useState(false);
  const busy = useRef(false);

  // No address chosen on this device yet: the one the student sent from last (Gesendet).
  useEffect(() => {
    if (start.from) return;
    let current = true;
    void mailbox
      .senderAddresses()
      .catch(() => null)
      .then((known) => {
        if (!current) return;
        const first = known?.kind === "ok" ? known.value[0] : undefined;
        if (first) {
          setFrom((typed) => typed || addressField([first]));
          setFilledFrom(addressField([first]));
        }
        setFromKnown(first !== undefined);
      });
    return () => {
      current = false;
    };
  }, [mailbox, start.from]);

  const own = parseAddressList(from).addresses;
  // Allen antworten: the student's own address, once known, isn't among the recipients.
  const ownAddress = own.length === 1 ? own[0]!.address.toLowerCase() : null;
  useEffect(() => {
    if (mode !== "allen" || !ownAddress) return;
    const without = (field: string) => {
      const { addresses } = parseAddressList(field);
      const others = addresses.filter((a) => a.address.toLowerCase() !== ownAddress);
      return others.length === addresses.length ? field : addressField(others);
    };
    const leave = (all: ComposeFields) => ({ ...all, to: without(all.to), cc: without(all.cc) });
    setFields(leave);
    setInitial(leave);
  }, [mode, ownAddress]);

  const recipients = {
    to: parseAddressList(fields.to),
    cc: parseAddressList(fields.cc),
    bcc: parseAddressList(fields.bcc),
  };
  const keys: readonly RecipientKey[] = ["to", "cc", "bcc"];
  const invalid = keys.flatMap((key) => recipients[key].invalid);
  const total = fields.files.reduce((sum, file) => sum + fileSizeOf(file), 0);

  /** The attachments' bytes; null once `problem` says why there are none. */
  const loadFiles = async (): Promise<OutgoingAttachment[] | null> => {
    const files: OutgoingAttachment[] = [];
    for (const file of fields.files) {
      if (file.kind === "picked") {
        files.push(file.file);
        continue;
      }
      if (!original) continue;
      const bytes = await mailbox.attachment(original.summary.folder, original.summary.uid, file.part);
      if (bytes.kind !== "ok") {
        setProblem(attachmentLostText(file.fileName));
        return null;
      }
      files.push({ fileName: file.fileName, mimeType: file.mimeType, bytes: bytes.value });
    }
    return files;
  };

  const mail = (files: readonly OutgoingAttachment[]) => ({
    to: recipients.to.addresses,
    cc: recipients.cc.addresses,
    bcc: recipients.bcc.addresses,
    subject: fields.subject.trim(),
    text: fields.text,
    ...threadOf(mode, original),
    attachments: files,
  });

  /** Runs one of the sheet's two ways out; true when it may close. */
  const run = async (kind: "sending" | "saving", work: () => Promise<boolean>): Promise<boolean> => {
    if (busy.current || otherAccount) return false;
    if (kind === "sending" && invalid.length) {
      setProblem(notAddresses(invalid));
      return false;
    }
    if (total > ATTACHMENTS_MAX_BYTES) {
      const [is, most] = [fileSize(total), fileSize(ATTACHMENTS_MAX_BYTES)];
      setProblem(`Die Anhänge sind zusammen zu groß (${is}, höchstens ${most}).`);
      return false;
    }
    busy.current = true;
    setProblem(null);
    setWorking(kind);
    touch(mailbox);
    try {
      const closes = await work();
      if (closes) setDone(true);
      return closes;
    } catch {
      // Nobody knows how far it came.
      const lost: MailFailure = { kind: "interrupted" };
      setProblem(kind === "sending" ? sendFailureText(lost) : draftFailureText(lost));
      return false;
    } finally {
      busy.current = false;
      setWorking(null);
    }
  };

  const send = () =>
    run("sending", async () => {
      const sender = own[0];
      if (own.length !== 1 || !sender) {
        setFromKnown(false);
        setProblem("Trag bei Von deine Uni-Adresse ein.");
        return false;
      }
      const files = await loadFiles();
      if (!files) return false;
      const result = await mailbox.send({ from: sender, ...mail(files) });
      if (result.kind !== "ok") {
        // The address at Von is what the server refused: the student must see it to change it.
        if (result.kind === "refused") setFromKnown(false);
        setProblem(sendFailureText(result));
        return false;
      }
      sentChanged();
      toast({ text: result.value.savedToSent ? "Gesendet." : "Gesendet. Die Kopie unter Gesendet fehlt." });
      void actions.mail.setMailFrom(addressField([sender])).catch(() => undefined);
      void settle();
      return true;
    });

  /** After sending; what doesn't work here is no news to the student, whose mail is out. */
  const settle = async () => {
    if (!original) return;
    const { summary, inReplyTo } = original;
    if (mode === "antworten" || mode === "allen") await markMails(mailbox, [summary], "answered", true);
    if (mode === "weiterleiten") await markMails(mailbox, [summary], "forwarded", true);
    if (mode !== "entwurf") return;
    await moveMails(mailbox, [summary], "trash");
    if (inReplyTo) await mailbox.markAnswered(inReplyTo).catch(() => undefined);
  };

  const save = () =>
    run("saving", async () => {
      const files = await loadFiles();
      if (!files) return false;
      const replaces = mode === "entwurf" && original ? original.summary : null;
      const result = await mailbox.saveDraft({ from: own[0] ?? null, ...mail(files) }, replaces);
      if (result.kind !== "ok") {
        setProblem(draftFailureText(result));
        return false;
      }
      if (replaces) {
        replaceMail(replaces, null);
        forgetOpened(replaces);
      }
      outdated("drafts");
      // A draft may be unfinished, but half an address can't be stored as a recipient.
      toast({ text: invalid.length ? withoutText(invalid) : "In Entwürfe gesichert." });
      return true;
    });

  /**
   * What is on its way is the mail as it was when it left, and the sheet closes behind it: a change meanwhile would be lost without
   * a word, so there is none. False when it came too late.
   */
  const change = (next: (all: ComposeFields) => ComposeFields): boolean => {
    if (busy.current || done) return false;
    setFields(next);
    return true;
  };

  return {
    fields,
    set: (patch: Partial<Omit<ComposeFields, "files">>) => change((all) => ({ ...all, ...patch })),
    attach: (files: readonly ComposeFile[]) => change((all) => withFiles(all, files)),
    detach: (file: ComposeFile) => change((all) => withoutFile(all, file)),
    from: { value: from, set: (typed: string) => busy.current || setFrom(typed), known: fromKnown },
    recipients: {
      problem: (key: RecipientKey) => (recipients[key].invalid.length ? notAddresses(recipients[key].invalid) : null),
      chosen: keys.flatMap((key) => recipients[key].addresses.map((a) => a.address)),
      any: keys.some((key) => recipients[key].addresses.length > 0),
      own: own.map((a) => a.address),
    },
    room: ATTACHMENTS_MAX_BYTES - total,
    dirty: !done && (changed(initial, fields) || senderChanged(mode, filledFrom, from)),
    done,
    problem: otherAccount ? OTHER_ACCOUNT_TEXT : problem,
    working,
    send,
    save,
    leave: () => setDone(true),
  };
}
