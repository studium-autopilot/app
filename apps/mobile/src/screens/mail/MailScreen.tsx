import type { MailFilter, MailFolder, MailSummary } from "@studium-autopilot/uni";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import { goBack } from "../../runtime/navigation";
import { useActions } from "../../state/store";
import { LockCard, PaneWidthProvider, Screen, SPACE, Txt, useTheme } from "../../ui";
import { MailboxPage } from "./MailboxPage";
import { mailListWidth, mayStandSideBySide } from "./mailLayout";
import { MailPage } from "./MailPage";
import { filterOf, folderOf } from "./mailFolders";
import { useMailKeys } from "./mailKeys";
import { searchFor } from "./mailSearch";
import { clearSearch, folderView, searchState, useFolder, useSearch } from "./mailStore";
import { useMailAccess } from "./useMailAccess";
import { editDraft } from "./useRowActions";

/** Postfach (`/postfach`): the list, and beside it the chosen mail where both fit. */
export function MailboxScreen() {
  return <Mail mailRoute={false} />;
}

/** A mail's own route (`/postfach/<uid>`): its page on a phone, the list with it chosen where both fit. */
export function MailScreen() {
  return <Mail mailRoute />;
}

/**
 * The list on the left, the mail on the right on an iPad and in the Windows app (Philip, 23.12., the exception from "no split
 * lists"), each scrolling on its own, or the student would lose the row they tapped. A tap in the list changes the mail in place,
 * without a step in the history. At first none is chosen and the right side says so: opening the newest by itself would mark it
 * read. Made too narrow, the window shows the chosen mail alone, with the way back to the list; made wide again, both. A phone
 * keeps one column, each mail on its own page.
 */
function Mail({ mailRoute }: { mailRoute: boolean }) {
  const params = useLocalSearchParams<{ uid?: string; ordner?: string; filter?: string }>();
  const access = useMailAccess();
  const actions = useActions();
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const sideBySide = mayStandSideBySide(window, desktopScreens());
  const [page, setPage] = useState<{ window: number; width: number } | null>(null);
  const uid = Number(params.uid);
  const chosen =
    params.uid === undefined
      ? null
      : {
          folder: folderOf(params.ordner),
          // A link with no mail number names no mail: its page says so instead of loading for good.
          uid: Number.isInteger(uid) && uid > 0 ? uid : 0,
        };
  const [folder, setFolder] = useState<MailFolder>(chosen?.folder ?? "inbox");
  // A mail opened from a narrowed list leafs through that list, on a page of its own too.
  const [filter, setFilter] = useState<MailFilter | null>(() => filterOf(params.filter));

  // A search can start on a mail's page, for its folder and unfiltered: the list shows the folder the hits are from.
  const search = useSearch();
  if (search.text && (search.folder !== folder || search.filter !== filter)) {
    setFolder(search.folder);
    setFilter(search.filter);
  }

  const { unseen } = useFolder("inbox");
  useEffect(() => {
    if (unseen !== null) void actions.mail.noteUnread(unseen);
  }, [actions, unseen]);
  // The list's page went: the next visit starts without its search.
  useEffect(() => (mailRoute ? undefined : clearSearch), [mailRoute]);

  const close = () => (mailRoute ? goBack("/postfach") : router.setParams({ uid: undefined, ordner: undefined }));
  const mailbox = access?.kind === "ready" ? access.mailbox : null;
  const paramsOf = (next: Pick<MailSummary, "folder" | "uid">) => ({ uid: String(next.uid), ordner: next.folder });
  const turn = (next: MailSummary) => router.setParams(paramsOf(next));
  const open = (next: MailSummary) =>
    router.push({ pathname: "/postfach/[uid]", params: { ...paramsOf(next), ...(filter ? { filter } : {}) } });
  /** Every mail with an address, in the list: beside the mail, or on the way back from it. */
  const find = (address: string, split: boolean) => {
    if (!mailbox) return;
    searchFor(mailbox, chosen?.folder ?? folder, address);
    if (split) return;
    // Straight to the list, also from a mail reached through another one's conversation.
    if (mailRoute) router.dismissTo("/postfach");
    else close();
  };
  const mail = (back: boolean) =>
    !chosen ? null : mailbox ? (
      <MailPage
        key={`${chosen.folder}:${chosen.uid}`}
        mailbox={mailbox}
        {...chosen}
        filter={filter}
        back={back}
        onClose={close}
        onTurn={turn}
        onOpen={back && mailRoute ? open : turn}
        onSearch={(address) => find(address, !back)}
      />
    ) : (
      <Screen head={{ title: "Mail", back, onBack: close }}>
        {access ? (
          <LockCard
            title="Uni-Postfach"
            text="Mit deinem Uni-Login liest und schreibst du hier deine Uni-Mails."
            lock={access.kind === "refused" ? "refused" : "none"}
          />
        ) : null}
      </Screen>
    );
  const list = (split: boolean) => (
    <MailboxPage
      access={access}
      folder={folder}
      onFolder={setFolder}
      filter={filter}
      onFilter={setFilter}
      chosen={split ? chosen : null}
      split={split}
      ownRoute={!mailRoute}
      onOpen={split ? turn : open}
      onClose={close}
    />
  );
  useMailKeys({
    new: mailbox ? () => router.push("/mail-neu") : undefined,
    // With none chosen the first press opens the newest; from then on the mail's own page listens (`MailPage`).
    older: chosen
      ? undefined
      : () => {
          const [first] = (searchState().hits ?? folderView(folder, filter)).mails;
          if (first) (first.folder === "drafts" ? editDraft : sideBySide ? turn : open)(first);
        },
  });

  if (!sideBySide) return mail(true) ?? list(false);
  const width = page?.window === window.width ? page.width : window.width;
  const listWidth = mailbox ? mailListWidth(width, window.fontScale) : null;
  return (
    <View
      style={[styles.page, { backgroundColor: colors.bg }]}
      onLayout={(event) => setPage({ window: window.width, width: event.nativeEvent.layout.width })}
    >
      {listWidth === null ? (
        <View style={styles.fill}>{mail(true) ?? list(false)}</View>
      ) : (
        <>
          <PaneWidthProvider value={listWidth}>
            <View style={[styles.list, { width: listWidth, borderRightColor: colors.border }]}>{list(true)}</View>
          </PaneWidthProvider>
          <PaneWidthProvider value={width - listWidth}>
            <View style={styles.fill}>{mail(false) ?? <NoneChosen folder={folder} />}</View>
          </PaneWidthProvider>
        </>
      )}
    </View>
  );
}

/** The right side before a mail is chosen; nothing where the list has none to choose. */
function NoneChosen({ folder }: { folder: MailFolder }) {
  const { mails } = useFolder(folder);
  if (!mails.length) return <View style={styles.none} />;
  return (
    <View style={styles.none}>
      <Txt tone="muted">Wähle links eine Mail aus.</Txt>
      {desktopScreens() ? (
        <Txt variant="meta" tone="muted" style={styles.keys}>
          Mit der Tastatur: J und K blättern, R antwortet, W leitet weiter, U markiert als ungelesen, Entf löscht, N
          schreibt eine neue Mail.
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: "row" },
  list: { borderRightWidth: StyleSheet.hairlineWidth },
  fill: { flex: 1, minWidth: 0 },
  none: { flex: 1, alignItems: "center", justifyContent: "center", gap: SPACE.s, padding: SPACE.xl },
  keys: { textAlign: "center", maxWidth: 380 },
});
