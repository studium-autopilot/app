import type { MailFilter, MailFolder, MailSummary } from "@studium-autopilot/uni";
import { router, Stack } from "expo-router";
import { useState } from "react";
import type { MailAccess } from "../../services/mail";
import { useSnapshotSelector } from "../../state/store";
import { count, EmptyState, LockCard, type PageAction, Screen, showActionSheet, Txt, useLayout } from "../../ui";
import { ListTools } from "./ListTools";
import { folderName, furtherFolders, isMainFolder } from "./mailFolders";
import { MailList, type Chosen } from "./MailList";
import { narrowedAnew } from "./mailLists";
import { moreHits, searchAgain, searchFor } from "./mailSearch";
import { loadFolder } from "./mailSession";
import { listKey, picksIn, type Picks } from "./mailPicks";
import { mailKey, useFolder, useFolders, useSearch } from "./mailStore";
import { PickedBar } from "./PickedBar";
import { SignatureSheet } from "./SignatureSheet";
import { useMailActions } from "./useMailActions";
import { useMailboxLoad } from "./useMailboxLoad";
import { useRowActions } from "./useRowActions";

const EMPTY_TEXT: Readonly<Record<string, string>> = {
  inbox: "Keine Mails im Eingang.",
  sent: "Noch keine gesendeten Mails.",
  drafts: "Keine Entwürfe.",
  trash: "Der Papierkorb ist leer.",
  junk: "Kein Spam.",
};
const FILTERED_EMPTY: Readonly<Record<MailFilter, string>> = {
  unread: "Alles gelesen.",
  flagged: "Keine markierten Mails.",
};

/**
 * Postfach's list: the uni mailbox, loaded when the page opens, on pull and while it stays open (no background fetching).
 * Eingang, Gesendet and Entwürfe stand side by side, every other folder behind the folder button, whose list has the way back to
 * Eingang; newest first, 50 at a time. A search or a filter takes the list's place with what the server found in the whole
 * folder. Without the native module (an older binary) the page says the Postfach comes with the next app version; without a
 * login, or after the university refused it, the lock card.
 */
export function MailboxPage({
  access,
  folder,
  onFolder,
  filter,
  onFilter,
  chosen,
  split,
  ownRoute,
  onOpen,
  onClose,
}: {
  access: MailAccess | null;
  folder: MailFolder;
  onFolder: (folder: MailFolder) => void;
  filter: MailFilter | null;
  onFilter: (filter: MailFilter | null) => void;
  chosen: Chosen;
  /** The mail stands beside the list: its row is marked, and no row points to another page. */
  split: boolean;
  /** The list's own address; beside a mail opened by the mail's address it is the same page, and the head has no way back. */
  ownRoute: boolean;
  onOpen: (mail: MailSummary) => void;
  /** Closes the mail beside the list. */
  onClose: () => void;
}) {
  const { gap } = useLayout();
  const mailbox = access?.kind === "ready" ? access.mailbox : null;
  const clock = useSnapshotSelector((s) => s.clock);
  const folders = useFolders();
  const view = useFolder(folder, filter);
  const search = useSearch();
  const actions = useMailActions(mailbox);
  const list = listKey(folder, filter, search.hits ? search.text : "");
  const [picks, setPicks] = useState<Picks | null>(null);
  const picked = picksIn(picks, list);
  if (picks && !picked) setPicks(null);
  const setPicked = (mails: ReadonlySet<string> | null) => setPicks(mails && { list, mails });
  const [signature, setSignature] = useState(false);
  useMailboxLoad(mailbox, folder, filter);

  const shown = search.hits?.mails ?? view.mails;
  const pickedMails = picked ? shown.filter((mail) => picked.has(mailKey(mail))) : [];
  const rowActions = useRowActions({
    actions,
    open: onOpen,
    toggle: (mail) =>
      setPicks((before) => {
        const mails = new Set(picksIn(before, list));
        if (!mails.delete(mailKey(mail))) mails.add(mailKey(mail));
        return { list, mails };
      }),
    pick: (mail) => setPicked(new Set([mailKey(mail)])),
    close: (mail) => {
      if (chosen?.uid === mail.uid && chosen.folder === mail.folder) onClose();
    },
  });

  const change = (to: { folder?: MailFolder; filter?: MailFilter | null }) => {
    const next = { folder: to.folder ?? folder, filter: to.filter === undefined ? filter : to.filter };
    // The picked mails are of the list left behind.
    setPicked(null);
    if (next.folder !== folder) onFolder(next.folder);
    if (next.filter !== filter) {
      if (next.filter) narrowedAnew(next.folder, next.filter);
      onFilter(next.filter);
    }
    if (mailbox && search.text) searchFor(mailbox, next.folder, search.text, next.filter);
  };

  const chooseFolder = () => {
    const further = furtherFolders(folders).filter((other) => other !== folder);
    const all: MailFolder[] = isMainFolder(folder) ? further : ["inbox", ...further];
    showActionSheet(
      {
        title: "Ordner",
        options: [...all.map((other) => folderName(other, folders)), "Abbrechen"],
        cancelButtonIndex: all.length,
      },
      (index) => {
        const next = all[index];
        if (next) change({ folder: next, filter: null });
      },
    );
  };
  const more = () => {
    const entries: [string, () => void][] = [
      ...(shown.length ? [["Auswählen", () => setPicked(new Set())] as [string, () => void]] : []),
      // It means the whole folder, so only where the list shows the whole folder's unread mails.
      ...(view.unseen && !search.hits && filter !== "flagged" && folder !== "sent" && folder !== "drafts"
        ? [["Alle als gelesen markieren", () => void actions.allSeen(folder, shown)] as [string, () => void]]
        : []),
      ["Signatur", () => setSignature(true)],
    ];
    showActionSheet(
      { options: [...entries.map(([label]) => label), "Abbrechen"], cancelButtonIndex: entries.length },
      (index) => entries[index]?.[1](),
    );
  };
  const headActions: PageAction[] = !mailbox
    ? []
    : picked
      ? [{ text: "Fertig", label: "Fertig", onPress: () => setPicked(null) }]
      : [
          ...(furtherFolders(folders).length
            ? [{ icon: "folder" as const, label: "Ordner", onPress: chooseFolder }]
            : []),
          { icon: "ellipsis.circle", label: "Mehr", onPress: more },
          { icon: "square.and.pencil", label: "Neue Mail", onPress: () => router.push("/mail-neu") },
        ];
  const main = isMainFolder(folder);
  const head = {
    title: main ? "Postfach" : folderName(folder, folders),
    back: main ? (ownRoute ? undefined : false) : true,
    ...(main ? {} : { onBack: () => change({ folder: "inbox", filter: null }) }),
    actions: headActions,
    below: !mailbox ? undefined : picked ? (
      <PickedBar
        picked={pickedMails}
        shown={shown}
        actions={actions}
        onPick={setPicked}
        onDone={() => {
          setPicked(null);
          if (pickedMails.some((mail) => mail.uid === chosen?.uid && mail.folder === chosen.folder)) onClose();
        }}
      />
    ) : (
      <ListTools
        folder={folder}
        onFolder={(next) => change({ folder: next })}
        search={search.text}
        onSearch={(text) => mailbox && searchFor(mailbox, folder, text, filter)}
        filter={filter}
        onFilter={(next) => change({ filter: next })}
      />
    ),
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
  const rows = { chosen, split, picked, actions: rowActions };
  const { hits } = search;
  const refresh = () => loadFolder(mailbox, folder, "refresh", clock.now(), filter);
  return (
    <>
      {/* From iOS 26 on a swipe anywhere on the page goes back, which would take the rows' swipe to the right; the one from the
          left edge stays. */}
      <Stack.Screen options={{ fullScreenGestureEnabled: false }} />
      <Screen
        head={head}
        // The list's rows are the page's blocks and stand without a gap (`MailList`).
        gap={0}
        // The bar of what to do with the picked mails stays in sight while the student looks for more.
        pinned={picked !== null}
        onRefresh={async () => {
          const loaded = await refresh();
          if (hits) await searchAgain(mailbox);
          return loaded;
        }}
      >
        {hits && search.loadedOnly ? (
          <Txt variant="meta" tone="warn" style={{ marginBottom: gap }}>
            Der Mailserver der Uni ist gerade nicht erreichbar. Durchsucht sind nur die geladenen Mails, ohne ihren
            Text.
          </Txt>
        ) : null}
        {hits ? (
          <MailList
            view={hits}
            waiting="Sucht …"
            empty={`${search.loadedOnly ? "Keine geladene Mail" : "Keine Mail"} mit „${search.text.trim()}“ gefunden.`}
            hits={count(hits.total ?? hits.mails.length, "Treffer", "Treffer")}
            onMore={() => void moreHits(mailbox)}
            onRetry={() => void searchAgain(mailbox)}
            rows={rows}
          />
        ) : (
          <MailList
            view={view}
            waiting="Lädt …"
            empty={
              view.loadedAt === null
                ? null
                : filter
                  ? FILTERED_EMPTY[filter]
                  : (EMPTY_TEXT[folder] ?? "Keine Mails hier.")
            }
            onMore={() => void loadFolder(mailbox, folder, "more", clock.now(), filter)}
            onRetry={() => void refresh()}
            rows={rows}
          />
        )}
      </Screen>
      <SignatureSheet visible={signature} onClose={() => setSignature(false)} />
    </>
  );
}
