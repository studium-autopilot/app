import {
  forwardSubject,
  parseAddressList,
  replyRecipients,
  replyReferences,
  replySubject,
  type MailAddress,
  type MailFolder,
  type MailMessage,
  type OutgoingAttachment,
} from "@studium-autopilot/uni";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions } from "../../state/store";
import { pickFiles } from "../../platform/pickFiles";
import { Button, fileSize, Row, RowGroup, SheetScreen, SPACE, TextField, Txt, useToast } from "../../ui";
import { openedMail, sentChanged, touch } from "./mailSession";
import { attachmentLostText, sendFailureText } from "./mailFailureText";
import { addressField, attachmentMeta, forwarded, quoted, replyIntro } from "./mailText";
import { useMailAccess } from "./useMailAccess";
import type { MailAccess } from "../../services/mail";

type Mode = "neu" | "antworten" | "allen" | "weiterleiten";

/** What a mail may carry in attachments, read into memory: well under the server's 60 MB once base64 adds a third. */
const ATTACHMENTS_MAX_BYTES = 25_000_000;

/** An attachment of the new mail: picked from Files, or one of a forwarded mail's, fetched when sending. */
type Draft =
  | { kind: "picked"; file: OutgoingAttachment }
  | { kind: "original"; part: string; fileName: string; mimeType: string; encodedSize: number };

const sizeOf = (draft: Draft) =>
  draft.kind === "picked" ? draft.file.bytes.length : Math.round((draft.encodedSize * 3) / 4);

/**
 * Neue Mail, Antworten, Allen antworten, Weiterleiten: Von, An, Kopie, Blindkopie, Betreff, the text and attachments from
 * Files. A reply quotes the original under the cursor, a forward carries its text and attachments. "Senden" waits for a
 * recipient (Philip, 23.12.); what is typed as one and isn't an address says so once the field is left. It sends through the
 * uni's mail server and puts a copy into Gesendet; the sheet stays open with what was typed when that fails.
 */
export function ComposeSheet() {
  const params = useLocalSearchParams<{ modus?: string }>();
  const access = useMailAccess();
  // The mail a reply quotes is read once the mailbox is known: before, it could be another login's.
  if (!access)
    return (
      <SheetScreen title={titleOf(modeOf(params.modus))} closeLabel="Abbrechen">
        {null}
      </SheetScreen>
    );
  return <ComposeForm access={access} />;
}

const modeOf = (modus: string | undefined): Mode =>
  (["antworten", "allen", "weiterleiten"] as const).find((m) => m === modus) ?? "neu";
const notAddresses = (typed: readonly string[]) => `Das ist keine Mail-Adresse: ${typed.join(", ")}.`;
const titleOf = (mode: Mode) => (mode === "neu" ? "Neue Mail" : mode === "weiterleiten" ? "Weiterleiten" : "Antworten");

function ComposeForm({ access }: { access: MailAccess }) {
  const params = useLocalSearchParams<{ modus?: string; ordner?: string; uid?: string; an?: string }>();
  const mode = modeOf(params.modus);
  const mailbox = access.kind === "ready" ? access.mailbox : null;
  const original: MailMessage | null =
    mode === "neu" ? null : openedMail(mailbox, (params.ordner ?? "inbox") as MailFolder, Number(params.uid));
  const actions = useActions();
  const toast = useToast();

  const [from, setFrom] = useState("");
  const initial = useMemo(() => start(mode, original), [mode, original]);
  const [to, setTo] = useState(params.an ?? initial.to);
  const [cc, setCc] = useState(initial.cc);
  const [bcc, setBcc] = useState("");
  const [copies, setCopies] = useState(initial.cc !== "");
  const [subject, setSubject] = useState(initial.subject);
  const [text, setText] = useState(initial.text);
  const [attachments, setAttachments] = useState<Draft[]>(initial.attachments);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // The sending address: as chosen on this device before, else the one the student sent from last (Gesendet).
  useEffect(() => {
    if (!mailbox) return;
    let current = true;
    void (async () => {
      const chosen = await actions.mail.mailFrom();
      if (chosen) return current && setFrom((f) => f || chosen);
      const known = await mailbox.senderAddresses();
      const first = known.kind === "ok" ? known.value[0] : undefined;
      if (first && current) setFrom((f) => f || addressField([first]));
    })();
    return () => {
      current = false;
    };
  }, [mailbox, actions]);

  const own = parseAddressList(from).addresses;
  // Allen antworten: the student's own address, once known, isn't among the recipients.
  const ownAddress = own.length === 1 ? own[0]!.address.toLowerCase() : null;
  useEffect(() => {
    if (mode !== "allen" || !ownAddress) return;
    const without = (field: string) =>
      addressField(parseAddressList(field).addresses.filter((a) => a.address.toLowerCase() !== ownAddress));
    setTo((t) => without(t));
    setCc((c) => without(c));
  }, [mode, ownAddress]);
  const recipients = { to: parseAddressList(to), cc: parseAddressList(cc), bcc: parseAddressList(bcc) };
  const invalid = [...recipients.to.invalid, ...recipients.cc.invalid, ...recipients.bcc.invalid];
  const hasRecipient = [recipients.to, recipients.cc, recipients.bcc].some((field) => field.addresses.length > 0);
  /** The recipient fields the student has left once: only those say what isn't an address, not while it is being typed. */
  const [left, setLeft] = useState<ReadonlySet<"to" | "cc" | "bcc">>(new Set());
  const recipientField = (field: "to" | "cc" | "bcc") => ({
    problem: left.has(field) && recipients[field].invalid.length ? notAddresses(recipients[field].invalid) : null,
    onBlur: () => setLeft((fields) => new Set([...fields, field])),
    autoCapitalize: "none" as const,
    autoCorrect: false,
    keyboardType: "email-address" as const,
  });
  const total = attachments.reduce((sum, a) => sum + sizeOf(a), 0);

  const add = async () => {
    const { files, tooLarge } = await pickFiles(ATTACHMENTS_MAX_BYTES - total);
    setAttachments((all) => [
      ...all,
      ...files.map((file): Draft => ({
        kind: "picked",
        file: { fileName: file.name, mimeType: file.mimeType, bytes: file.bytes },
      })),
    ]);
    if (tooLarge.length) toast({ text: `Zu groß für eine Mail: ${tooLarge.join(", ")}.` });
  };

  const send = async () => {
    if (!mailbox) return;
    const sender = own[0];
    if (own.length !== 1 || !sender) return setProblem("Trag bei Von deine Uni-Adresse ein.");
    if (invalid.length) return setProblem(notAddresses(invalid));
    if (total > ATTACHMENTS_MAX_BYTES)
      return setProblem(
        `Die Anhänge sind zusammen zu groß (${fileSize(total)}, höchstens ${fileSize(ATTACHMENTS_MAX_BYTES)}).`,
      );
    setProblem(null);
    setSending(true);
    touch(mailbox);
    try {
      const files: OutgoingAttachment[] = [];
      for (const draft of attachments) {
        if (draft.kind === "picked") {
          files.push(draft.file);
          continue;
        }
        if (!original) continue;
        const bytes = await mailbox.attachment(original.summary.folder, original.summary.uid, draft.part);
        if (bytes.kind !== "ok") return setProblem(attachmentLostText(draft.fileName));
        files.push({ fileName: draft.fileName, mimeType: draft.mimeType, bytes: bytes.value });
      }
      const result = await mailbox.send({
        from: sender,
        to: recipients.to.addresses,
        cc: recipients.cc.addresses,
        bcc: recipients.bcc.addresses,
        subject,
        text,
        ...(original && (mode === "antworten" || mode === "allen")
          ? replyReferences(original)
          : { inReplyTo: null, references: [] }),
        attachments: files,
      });
      if (result.kind !== "ok") return setProblem(sendFailureText(result));
      await actions.mail.setMailFrom(addressField([sender]));
      sentChanged();
      toast({ text: result.value.savedToSent ? "Gesendet." : "Gesendet. Die Kopie unter Gesendet fehlt." });
      if (router.canGoBack()) router.back();
    } finally {
      setSending(false);
    }
  };

  const title = titleOf(mode);
  if (access.kind !== "ready") {
    return (
      <SheetScreen title={title} closeLabel="Abbrechen">
        <Txt tone="muted">
          {access.kind === "no-module"
            ? "Das Postfach kommt mit der nächsten App-Version."
            : "Zum Schreiben braucht die App deinen Uni-Login."}
        </Txt>
      </SheetScreen>
    );
  }
  return (
    <SheetScreen
      title={title}
      closeLabel="Abbrechen"
      keyboard
      gap={SPACE.l}
      action={{
        label: sending ? "Sendet …" : "Senden",
        onPress: () => void send(),
        disabled: sending || !mailbox || !hasRecipient,
      }}
    >
      {problem ? <Txt tone="warn">{problem}</Txt> : null}
      <View style={styles.fields}>
        <TextField
          label="Von"
          value={from}
          onChangeText={setFrom}
          placeholder="vorname.nachname@student.uni-tuebingen.de"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <TextField
          label="An"
          value={to}
          onChangeText={setTo}
          autoFocus={mode === "neu" && !params.an}
          {...recipientField("to")}
        />
        {copies ? (
          <>
            <TextField label="Kopie" value={cc} onChangeText={setCc} {...recipientField("cc")} />
            <TextField label="Blindkopie" value={bcc} onChangeText={setBcc} {...recipientField("bcc")} />
          </>
        ) : (
          <Button
            label="Kopie und Blindkopie"
            icon="plus"
            variant="quiet"
            small
            flush="leading"
            onPress={() => setCopies(true)}
          />
        )}
        <TextField label="Betreff" value={subject} onChangeText={setSubject} />
        <TextField
          label="Text"
          value={text}
          onChangeText={setText}
          multiline
          lines={10}
          autoFocus={mode === "antworten" || mode === "allen"}
        />
      </View>
      {/* Labelled as the fields are, at the margin: a group's caps label stood a step in from them. */}
      <View style={styles.attachments}>
        <Txt variant="label" tone="muted">
          Anhänge
        </Txt>
        <RowGroup framed={false}>
          {attachments.map((draft, i) => {
            const name = draft.kind === "picked" ? draft.file.fileName : draft.fileName;
            const meta =
              draft.kind === "picked"
                ? attachmentMeta(name, draft.file.mimeType, Math.ceil((draft.file.bytes.length * 4) / 3))
                : attachmentMeta(name, draft.mimeType, draft.encodedSize);
            return (
              <Row
                key={`${name}-${i}`}
                title={name}
                meta={meta}
                dense
                end={{
                  kind: "node",
                  node: (
                    <Button
                      label="Entfernen"
                      variant="quiet"
                      small
                      accessibilityLabel={`${name} entfernen`}
                      onPress={() => setAttachments((all) => all.filter((_, j) => j !== i))}
                    />
                  ),
                }}
              />
            );
          })}
        </RowGroup>
        <Button label="Anhang hinzufügen" icon="paperclip" onPress={() => void add()} />
      </View>
    </SheetScreen>
  );
}

/** The fields a reply or forward starts with. */
function start(
  mode: Mode,
  original: MailMessage | null,
): { to: string; cc: string; subject: string; text: string; attachments: Draft[] } {
  if (!original || mode === "neu") return { to: "", cc: "", subject: "", text: "", attachments: [] };
  const { summary } = original;
  if (mode === "weiterleiten") {
    return {
      to: "",
      cc: "",
      subject: forwardSubject(summary.subject),
      text: `\n\n${forwarded(summary, original.text)}`,
      attachments: original.attachments.map((a): Draft => ({
        kind: "original",
        part: a.part,
        fileName: a.fileName,
        mimeType: a.mimeType,
        encodedSize: a.encodedSize,
      })),
    };
  }
  // A reply to one's own sent mail goes to its recipients; the student's address leaves reply-all once the sheet knows it.
  const own: MailAddress[] = summary.folder === "sent" && summary.from ? [summary.from] : [];
  const recipients = replyRecipients(original, mode === "allen" ? "reply-all" : "reply", own);
  return {
    to: addressField(recipients.to),
    cc: addressField(recipients.cc),
    subject: replySubject(summary.subject),
    text: `\n\n${quoted(replyIntro(summary.receivedAt, summary.from), original.text)}`,
    attachments: [],
  };
}

const styles = StyleSheet.create({
  fields: { gap: SPACE.m },
  attachments: { gap: SPACE.xs },
});
