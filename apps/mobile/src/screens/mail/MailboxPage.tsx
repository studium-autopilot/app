import type { MailFolder, MailRef, MailSummary } from "@studium-autopilot/uni";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import type { MailAccess } from "../../services/mail";
import { useSnapshotSelector } from "../../state/store";
import {
  Button,
  count,
  DenseRow,
  EmptyState,
  LockCard,
  RowGroup,
  type RowState,
  Screen,
  SearchField,
  Segmented,
  SPACE,
  Txt,
  useTheme,
} from "../../ui";
import { useNow } from "../model/useNow";
import { failureText } from "./mailFailureText";
import { moreHits, searchAgain, searchFor } from "./mailSearch";
import { loadFolder, useFolder, useSearch, type FolderView } from "./mailSession";
import { FOLDER_LABEL, NO_SUBJECT, listTime, rowPerson } from "./mailText";

const FOLDERS: readonly MailFolder[] = ["inbox", "sent", "drafts"];

const EMPTY_TEXT: Readonly<Record<MailFolder, string>> = {
  inbox: "Keine Mails im Eingang.",
  sent: "Noch keine gesendeten Mails.",
  drafts: "Keine Entwürfe.",
};

/** What the field searches: the folder shown, all of it. */
const SEARCH_LABEL: Readonly<Record<MailFolder, string>> = {
  inbox: "Eingang durchsuchen",
  sent: "Gesendet durchsuchen",
  drafts: "Entwürfe durchsuchen",
};

/** Which mail is open beside the list. */
type Chosen = Pick<MailRef, "folder" | "uid"> | null;

/**
 * Postfach's list: the uni mailbox, loaded when the page opens and on pull (no background fetching). Eingang, Gesendet and
 * Entwürfe as one list each, newest first, 50 at a time; a search takes the list's place with what the server found in the whole
 * folder. Without the native module (an older binary) the page says the Postfach comes with the next app version; without a
 * login, or after the university refused it, the lock card.
 */
export function MailboxPage({
  access,
  folder,
  onFolder,
  chosen,
  split,
  ownRoute,
  onOpen,
}: {
  access: MailAccess | null;
  folder: MailFolder;
  onFolder: (folder: MailFolder) => void;
  chosen: Chosen;
  /** The mail stands beside the list: its row is marked, and no row points to another page. */
  split: boolean;
  /** The list's own address; beside a mail opened by the mail's address it is the same page, and the head has no way back. */
  ownRoute: boolean;
  onOpen: (mail: MailSummary) => void;
}) {
  const mailbox = access?.kind === "ready" ? access.mailbox : null;
  const clock = useSnapshotSelector((s) => s.clock);
  const inbox = useFolder("inbox");
  const view = useFolder(folder);
  const search = useSearch();

  // Every time the page comes into view or the folder changes; a list loaded under a minute ago stays as it is.
  useFocusEffect(
    useCallback(() => {
      if (mailbox) void loadFolder(mailbox, folder, "first", clock.now());
    }, [mailbox, folder, clock]),
  );

  const compose = () => router.push("/mail-neu");
  const change = (next: MailFolder) => {
    onFolder(next);
    if (mailbox && search.text) searchFor(mailbox, next, search.text);
  };
  const head = {
    title: "Postfach",
    back: ownRoute ? undefined : false,
    actions: mailbox ? [{ icon: "square.and.pencil" as const, label: "Neue Mail", onPress: compose }] : [],
    below: mailbox ? (
      <View style={styles.tools}>
        <Segmented
          options={FOLDERS.map((key) => ({
            key,
            label: FOLDER_LABEL[key],
            news: key === "inbox" ? (inbox.unseen ?? 0) : 0,
          }))}
          value={folder}
          onChange={change}
        />
        <SearchField
          value={search.text}
          onChange={(text) => searchFor(mailbox, folder, text)}
          placeholder={SEARCH_LABEL[folder]}
        />
      </View>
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
  if (!mailbox) {
    return (
      <Screen head={head}>
        <LockCard
          title="Uni-Postfach"
          text="Mit deinem Uni-Login liest und schreibst du hier deine Uni-Mails."
          lock={access.kind === "refused" ? "refused" : "none"}
        />
      </Screen>
    );
  }
  const row = { chosen, split, onOpen };
  const { hits } = search;
  if (hits) {
    return (
      <Screen
        head={head}
        onRefresh={async () => {
          const loaded = await loadFolder(mailbox, folder, "refresh", clock.now());
          await searchAgain(mailbox);
          return loaded;
        }}
      >
        {search.loadedOnly ? (
          <Txt variant="meta" tone="warn">
            Der Mailserver der Uni ist gerade nicht erreichbar. Durchsucht sind nur die geladenen Mails, ohne ihren
            Text.
          </Txt>
        ) : null}
        <MailList
          view={hits}
          waiting="Sucht …"
          empty={`${search.loadedOnly ? "Keine geladene Mail" : "Keine Mail"} mit „${search.text.trim()}“ gefunden.`}
          label={hits.total === null ? undefined : count(hits.total, "Treffer", "Treffer")}
          onMore={() => void moreHits(mailbox)}
          row={row}
        />
      </Screen>
    );
  }
  return (
    <Screen head={head} onRefresh={() => loadFolder(mailbox, folder, "refresh", clock.now())}>
      <MailList
        view={view}
        waiting="Lädt …"
        empty={view.loadedAt === null ? null : EMPTY_TEXT[folder]}
        onMore={() => void loadFolder(mailbox, folder, "more", clock.now())}
        row={row}
      />
    </Screen>
  );
}

interface RowProps {
  chosen: Chosen;
  split: boolean;
  onOpen: (mail: MailSummary) => void;
}

/** A folder's mails or a search's hits: what went wrong, the rows, and the way to older ones. */
function MailList({
  view,
  waiting,
  empty,
  label,
  onMore,
  row,
}: {
  view: FolderView;
  waiting: string;
  /** Said when there is none; null before anything was asked. */
  empty: string | null;
  label?: string;
  onMore: () => void;
  row: RowProps;
}) {
  const { today } = useNow();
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
      {view.mails.length ? (
        <RowGroup label={label}>
          {view.mails.map((mail) => (
            <MailRow key={mail.uid} mail={mail} today={today} {...row} />
          ))}
        </RowGroup>
      ) : view.loading === "first" ? (
        <Txt tone="muted">{waiting}</Txt>
      ) : empty && !view.failure ? (
        <EmptyState text={empty} />
      ) : null}
      {view.older !== null && view.mails.length ? (
        <Button label="Ältere laden" busy={view.loading === "more"} onPress={onMore} />
      ) : null}
    </View>
  );
}

/**
 * A mail as Mail and Obsidian's Postfach list it: who wrote (the recipients in Gesendet and Entwürfe) with the time at the end of
 * that line, "markiert" and "Anhang" as words, the subject under it in the text's colour (review o2 #9: the time took a line of
 * its own on a phone, and the muted subject was the weakest text of a row it is the point of). Unread: a dot in front, name and
 * subject in semibold; read: no dot, the regular weight. The mail open beside the list stands on the accent's tint.
 */
function MailRow({ mail, today, chosen, split, onOpen }: { mail: MailSummary; today: string } & RowProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const states: RowState[] = [];
  if (mail.flagged) states.push({ label: "markiert", tone: "warn" });
  if (mail.hasAttachments) states.push({ label: "Anhang" });
  const person = rowPerson(mail.folder, mail.from, mail.to);
  const subject = mail.subject || NO_SUBJECT;
  const time = listTime(mail.receivedAt, today);
  // The dot stands on the name's line (19 pt, scaled with the text), not in the middle of a two-line row.
  const dot = {
    marginTop: ((19 - DOT) / 2) * Math.min(fontScale, 2),
    backgroundColor: mail.seen ? "transparent" : colors.info,
  };
  return (
    <DenseRow
      title={person}
      seen={mail.seen}
      states={states}
      aside={time}
      leading={<View style={[styles.dot, dot]} />}
      below={
        <Txt variant="denseTitle" weight={mail.seen ? "regular" : undefined}>
          {subject}
        </Txt>
      }
      inline
      selected={chosen?.uid === mail.uid && chosen.folder === mail.folder}
      end={split ? undefined : { kind: "chevron" }}
      onPress={() => onOpen(mail)}
      accessibilityLabel={[mail.seen ? null : "Ungelesen", person, subject, time, ...states.map((s) => s.label)]
        .filter(Boolean)
        .join(", ")}
    />
  );
}

const DOT = 9;

const styles = StyleSheet.create({
  tools: { gap: SPACE.s },
  list: { gap: SPACE.m },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, alignSelf: "flex-start", marginRight: -SPACE.xs },
});
