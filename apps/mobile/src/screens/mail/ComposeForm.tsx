import { campusDirectory } from "@studium-autopilot/core";
import type { Mailbox, MailMessage } from "@studium-autopilot/uni";
import { useNavigation, usePreventRemove } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { pickFiles } from "../../platform/pickFiles";
import { goBack } from "../../runtime/navigation";
import { listenKeys } from "../../runtime/usePageKeys";
import { useSnapshotSelector } from "../../state/store";
import { Button, Row, RowGroup, SheetScreen, showActionSheet, SPACE, TextField, Txt, useToast } from "../../ui";
import { forgotten, forgottenText, type ComposeFields, type ComposeFile, type ComposeMode } from "./composeFields";
import { knownPeople } from "./mailContacts";
import { isSendKey } from "./mailKeys";
import { mailStore } from "./mailStore";
import { attachmentMeta } from "./mailText";
import { RecipientField } from "./RecipientField";
import { useCompose, type RecipientKey } from "./useCompose";
import { useMailActions } from "./useMailActions";

/**
 * The form of a new mail: An, Kopie, Blindkopie, Betreff, the text and attachments from Files. A reply quotes the original under
 * the cursor, a forward carries its text and attachments. "Senden" waits for a recipient (Philip, 23.12.); what is typed as one
 * and isn't an address says so once the field is left. It sends through the uni's mail server and puts a copy into Gesendet; the
 * sheet stays open with what was typed when that fails. Closing it with something typed asks first, whichever way it is closed:
 * keep it in Entwürfe, drop it or go on writing.
 */
export function ComposeForm({
  mailbox,
  otherAccount,
  original,
  from,
  mode,
  start,
  title,
}: {
  mailbox: Mailbox;
  /** Another Uni-Login came meanwhile: the mail can be read and copied, not sent or kept. */
  otherAccount: boolean;
  original: MailMessage | null;
  from: string | null;
  mode: ComposeMode;
  start: ComposeFields;
  title: string;
}) {
  const compose = useCompose({ mailbox, otherAccount, mode, original, fields: start, from });
  const { fields, set, recipients, working, dirty } = compose;
  const toast = useToast();
  const navigation = useNavigation();
  const mailActions = useMailActions(mailbox);
  const [copies, setCopies] = useState(start.cc !== "" || start.bcc !== "");
  /** The recipient fields the student has left once: only those say what isn't an address, not while it is being typed. */
  const [left, setLeft] = useState<ReadonlySet<RecipientKey>>(new Set());
  const programme = useSnapshotSelector((s) => s.study.catalog);
  const own = recipients.own.join();
  const people = useMemo(
    () =>
      knownPeople(
        [...mailStore().views.values()].flatMap((view) => view.mails),
        campusDirectory(programme).contacts,
        own.split(","),
      ),
    [programme, own],
  );

  // Closed only once the guard below has let go, or it would ask again; the way out it stopped is taken up where there was one.
  const { done } = compose;
  const stopped = useRef<Parameters<typeof navigation.dispatch>[0] | null>(null);
  useEffect(() => {
    if (!done) return;
    if (stopped.current) navigation.dispatch(stopped.current);
    else goBack("/postfach");
  }, [done, navigation]);
  usePreventRemove(dirty || (working !== null && !done), ({ data }) => {
    // Going out or being kept right now: that answers the question by itself.
    if (working) return;
    showActionSheet(
      {
        title: mode === "entwurf" ? "Du hast den Entwurf geändert." : "Diese Mail ist noch nicht gesendet.",
        options: ["Entwurf sichern", mode === "entwurf" ? "Änderungen verwerfen" : "Mail verwerfen", "Weiterschreiben"],
        cancelButtonIndex: 2,
        destructiveButtonIndex: 1,
      },
      (index) => {
        if (index === 0) void compose.save();
        if (index !== 1) return;
        stopped.current = data.action;
        compose.leave();
      },
    );
  });

  const add = async () => {
    const { files, tooLarge } = await pickFiles(compose.room);
    const picked = files.map(({ name, mimeType, bytes }): ComposeFile => ({
      kind: "picked",
      file: { fileName: name, mimeType, bytes },
    }));
    if (picked.length && !compose.attach(picked))
      toast({ text: `Zu spät angehängt, nicht dabei: ${files.map(({ name }) => name).join(", ")}.` });
    if (tooLarge.length) toast({ text: `Zu groß für eine Mail: ${tooLarge.join(", ")}.` });
  };
  const canSend = !working && !otherAccount && recipients.any;
  const send = () => {
    if (!canSend) return;
    const question = forgottenText(forgotten(fields));
    if (!question) return void compose.send();
    showActionSheet(
      { title: question, options: ["Trotzdem senden", "Weiterschreiben"], cancelButtonIndex: 1 },
      (index) => {
        if (index === 0) void compose.send();
      },
    );
  };
  const latestSend = useRef(send);
  latestSend.current = send;
  useEffect(() => {
    if (!desktopScreens()) return;
    return listenKeys((press, place) => {
      if (place.dialog || !isSendKey(press)) return false;
      latestSend.current();
      return true;
    });
  }, []);

  // A reply starts above what it quotes: a field focused by the app has its cursor at the end of the text.
  const reply = mode === "antworten" || mode === "allen";
  const [cursor, setCursor] = useState<{ start: number; end: number } | undefined>({ start: 0, end: 0 });

  const editable = working === null;
  const recipientField = (key: RecipientKey) => ({
    value: fields[key],
    onChange: (value: string) => set({ [key]: value }),
    problem: left.has(key) ? recipients.problem(key) : null,
    onLeave: () => setLeft((keys) => new Set([...keys, key])),
    people,
    chosen: recipients.chosen,
    editable,
  });
  const showFrom = compose.from.known === false;
  // The text takes the room the other fields leave of the window: about 24 lines' height goes to them and the bar.
  const { height } = useWindowDimensions();
  const lines = Math.max(MIN_LINES, Math.floor(height / LINE) - 24);
  return (
    <SheetScreen
      title={title}
      closeLabel="Abbrechen"
      keyboard
      gap={SPACE.l}
      action={{ label: working === "sending" ? "Sendet …" : "Senden", onPress: send, disabled: !canSend }}
    >
      {compose.problem ? <Txt tone="warn">{compose.problem}</Txt> : null}
      {working === "saving" ? <Txt tone="muted">Sichert den Entwurf …</Txt> : null}
      <View style={styles.fields}>
        {showFrom || copies ? (
          <TextField
            label="Von"
            value={compose.from.value}
            onChangeText={compose.from.set}
            editable={editable}
            placeholder="vorname.nachname@student.uni-tuebingen.de"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
          />
        ) : null}
        <RecipientField label="An" autoFocus={!start.to && mode !== "entwurf"} {...recipientField("to")} />
        {copies ? (
          <>
            <RecipientField label="Kopie" {...recipientField("cc")} />
            <RecipientField label="Blindkopie" {...recipientField("bcc")} />
          </>
        ) : (
          <Button
            label={showFrom ? "Kopie und Blindkopie" : "Kopie, Blindkopie, Von"}
            icon="plus"
            variant="quiet"
            small
            flush="leading"
            style={styles.start}
            onPress={() => setCopies(true)}
          />
        )}
        <TextField
          label="Betreff"
          value={fields.subject}
          onChangeText={(subject) => set({ subject })}
          editable={editable}
        />
        <TextField
          label="Text"
          value={fields.text}
          onChangeText={(text) => set({ text })}
          editable={editable}
          multiline
          lines={lines}
          autoFocus={reply}
          selection={cursor}
          // From the first touch or letter on, the cursor is the student's.
          onSelectionChange={({ nativeEvent: { selection } }) => {
            if (cursor && (selection.start !== 0 || selection.end !== 0)) setCursor(undefined);
          }}
          onKeyPress={() => cursor && setCursor(undefined)}
        />
      </View>
      {/* Labelled as the fields are, at the margin: a group's caps label stood a step in from them. */}
      <View style={styles.attachments}>
        <Txt variant="label" tone="muted">
          Anhänge
        </Txt>
        <RowGroup framed={false}>
          {fields.files.map((file, i) => {
            const { fileName, mimeType } = file.kind === "picked" ? file.file : file;
            const encoded = file.kind === "picked" ? Math.ceil((file.file.bytes.length * 4) / 3) : file.encodedSize;
            return (
              <Row
                key={`${fileName}-${i}`}
                title={fileName}
                meta={attachmentMeta(fileName, mimeType, encoded)}
                dense
                end={{
                  kind: "node",
                  node: (
                    <Button
                      label="Entfernen"
                      variant="quiet"
                      small
                      accessibilityLabel={`${fileName} entfernen`}
                      disabled={!editable}
                      onPress={() => compose.detach(file)}
                    />
                  ),
                }}
              />
            );
          })}
        </RowGroup>
        <Button label="Anhang hinzufügen" icon="paperclip" disabled={!editable} onPress={() => void add()} />
      </View>
      {mode === "entwurf" && original ? (
        <Button
          label="Entwurf löschen"
          variant="quiet"
          destructive
          disabled={working !== null || otherAccount}
          onPress={() => {
            void mailActions.remove([original.summary]);
            compose.leave();
          }}
        />
      ) : null}
    </SheetScreen>
  );
}

/** The body text's line. */
const LINE = 22;
const MIN_LINES = 8;

const styles = StyleSheet.create({
  fields: { gap: SPACE.m },
  start: { alignSelf: "flex-start" },
  attachments: { gap: SPACE.xs },
});
