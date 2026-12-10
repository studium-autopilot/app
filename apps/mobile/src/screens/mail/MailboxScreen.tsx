import type { Mailbox, MailFolder, MailSummary } from "@studium-autopilot/uni";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";
import { DenseRow, type RowState } from "../../ui/DenseRow";
import { EmptyState } from "../../ui/EmptyState";
import { LockCard } from "../../ui/LockCard";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { Segmented } from "../../ui/Segmented";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { useNow } from "../model/useNow";
import { loadFolder, useFolder } from "./mailSession";
import { FOLDER_LABEL, NO_SUBJECT, failureText, listTime, rowPerson } from "./mailText";
import { useMailAccess } from "./useMailAccess";

const FOLDERS: readonly MailFolder[] = ["inbox", "sent", "drafts"];

const EMPTY_TEXT: Readonly<Record<MailFolder, string>> = {
  inbox: "Keine Mails im Eingang.",
  sent: "Noch keine gesendeten Mails.",
  drafts: "Keine Entwürfe.",
};

/**
 * Postfach: the uni mailbox, loaded when the page opens and on pull (no background fetching). Eingang, Gesendet and Entwürfe as
 * one list each, newest first, 50 at a time; a tapped mail opens its own page. Without the native module (an older binary) the
 * page says the Postfach comes with the next app version; without a login, or after the university refused it, the lock card.
 */
export function MailboxScreen() {
  const access = useMailAccess();
  const [folder, setFolder] = useState<MailFolder>("inbox");
  const mailbox = access?.kind === "ready" ? access.mailbox : null;
  const { clock } = useSnapshot();
  const inbox = useFolder("inbox");

  // Every time the page comes into view or the folder changes; a list loaded under a minute ago stays as it is.
  useFocusEffect(
    useCallback(() => {
      if (mailbox) void loadFolder(mailbox, folder, "first", clock.now());
    }, [mailbox, folder, clock]),
  );

  const compose = () => router.push("/mail-neu");
  const head = {
    title: "Postfach",
    actions: mailbox ? [{ icon: "square.and.pencil" as const, label: "Neue Mail", onPress: compose }] : [],
    below: mailbox ? (
      <Segmented
        options={FOLDERS.map((key) => ({ key, label: FOLDER_LABEL[key], count: key === "inbox" ? (inbox.unseen ?? 0) : 0 }))}
        value={folder}
        onChange={setFolder}
      />
    ) : undefined,
  };

  if (!access) return <Screen head={head}>{null}</Screen>;
  if (access.kind === "no-module") {
    return (
      <Screen head={head}>
        <EmptyState text="Das Postfach kommt mit der nächsten App-Version." />
      </Screen>
    );
  }
  if (access.kind === "no-login" || access.kind === "refused") {
    return (
      <Screen head={head}>
        <LockCard title="Uni-Postfach" text="Mit deinem Uni-Login liest und schreibst du hier deine Uni-Mails." lock={access.kind === "refused" ? "refused" : "none"} />
      </Screen>
    );
  }
  return (
    <Screen head={head} onRefresh={() => loadFolder(access.mailbox, folder, "refresh", clock.now())}>
      <FolderList mailbox={access.mailbox} folder={folder} />
    </Screen>
  );
}

function FolderList({ mailbox, folder }: { mailbox: Mailbox; folder: MailFolder }) {
  const view = useFolder(folder);
  const { today } = useNow();
  const { clock } = useSnapshot();
  const problem = view.failure ? failureText(view.failure) : null;
  const refused = view.failure?.kind === "login-failed" && problem === null;
  return (
    <View style={styles.list}>
      {refused ? <LockCard title="Uni-Postfach" text="" lock="refused" /> : null}
      {problem ? (
        <Txt variant="meta" tone="warn">
          {problem}
        </Txt>
      ) : null}
      {view.loading === "first" && !view.mails.length ? (
        <Txt tone="muted">Lädt …</Txt>
      ) : view.loadedAt !== null && !view.mails.length && !view.failure ? (
        <EmptyState text={EMPTY_TEXT[folder]} />
      ) : null}
      {view.mails.length ? (
        <RowGroup>
          {view.mails.map((mail) => (
            <MailRow key={mail.uid} mail={mail} today={today} />
          ))}
        </RowGroup>
      ) : null}
      {view.older !== null && view.mails.length ? (
        <Button label="Ältere laden" busy={view.loading === "more"} onPress={() => void loadFolder(mailbox, folder, "more", clock.now())} />
      ) : null}
    </View>
  );
}

/**
 * A mail as Mail and Obsidian's Postfach list it: who wrote (the recipients in Gesendet and Entwürfe) with the time at the end of
 * that line, "markiert" and "Anhang" as words, the subject under it in the text's colour (review o2 #9: the time took a line of
 * its own on a phone, and the muted subject was the weakest text of a row it is the point of). Unread: a dot in front, name and
 * subject in semibold; read: no dot, the regular weight.
 */
function MailRow({ mail, today }: { mail: MailSummary; today: string }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const states: RowState[] = [];
  if (mail.flagged) states.push({ label: "markiert", tone: "warn" });
  if (mail.hasAttachments) states.push({ label: "Anhang" });
  const person = rowPerson(mail.folder, mail.from, mail.to);
  const subject = mail.subject || NO_SUBJECT;
  const time = listTime(mail.receivedAt, today);
  // The dot stands on the name's line (19 pt, scaled with the text), not in the middle of a two-line row.
  const dot = { marginTop: ((19 - DOT) / 2) * Math.min(fontScale, 2), backgroundColor: mail.seen ? "transparent" : colors.info };
  return (
    <DenseRow
      title={person}
      seen={mail.seen}
      states={states}
      aside={time}
      leading={<View style={[styles.dot, dot]} />}
      below={<Txt style={[styles.subject, mail.seen ? null : styles.unread]}>{subject}</Txt>}
      inline
      end={{ kind: "chevron" }}
      onPress={() => router.push({ pathname: "/postfach/[uid]", params: { uid: String(mail.uid), ordner: mail.folder } })}
      accessibilityLabel={[mail.seen ? null : "Ungelesen", person, subject, time, ...states.map((s) => s.label)].filter(Boolean).join(", ")}
    />
  );
}

const DOT = 9;

const styles = StyleSheet.create({
  list: { gap: SPACE.m },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignSelf: "flex-start", marginRight: -SPACE.xs },
  // The row title's size and colour; unread in semibold like the name, so an unread mail stands out on both its lines.
  subject: { fontSize: 15, lineHeight: 19 },
  unread: { fontWeight: "600" },
});
