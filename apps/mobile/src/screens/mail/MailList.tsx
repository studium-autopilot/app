import type { MailRef } from "@studium-autopilot/uni";
import { StyleSheet, View } from "react-native";
import { Button, EmptyState, LockCard, RowGroup, SPACE, Txt } from "../../ui";
import { useNow } from "../model/useNow";
import { byDays } from "./mailDays";
import { failureText } from "./mailFailureText";
import { MailRow, type RowActions } from "./MailRow";
import { mailKey, type FolderView } from "./mailStore";

/** Which mail is open beside the list. */
export type Chosen = Pick<MailRef, "folder" | "uid"> | null;

export interface RowSetup {
  chosen: Chosen;
  split: boolean;
  /** By `mailKey`; null outside "Auswählen". */
  picked: ReadonlySet<string> | null;
  actions: RowActions;
}

/** A folder's mails under their days, or a search's hits as one group: what went wrong, the rows, and the way to older ones. */
export function MailList({
  view,
  waiting,
  empty,
  hits,
  onMore,
  onRetry,
  rows,
}: {
  view: FolderView;
  waiting: string;
  /** Said when there is none; null before anything was asked. */
  empty: string | null;
  /** The hits' own label ("3 Treffer"); absent for a folder. */
  hits?: string;
  onMore: () => void;
  onRetry: () => void;
  rows: RowSetup;
}) {
  const { today } = useNow();
  const problem = view.failure ? failureText(view.failure) : null;
  const refused = view.failure?.kind === "login-failed" && problem === null;
  const groups = hits === undefined ? byDays(view.mails, today) : [{ label: hits, mails: view.mails }];
  return (
    <View style={styles.list}>
      {refused ? <LockCard title="Uni-Postfach" text="" lock="refused" /> : null}
      {problem ? (
        <View style={styles.problem}>
          <Txt variant="meta" tone="warn" style={styles.sentence}>
            {problem}
          </Txt>
          {/* A mouse has no pull; on a phone it says what a pull would do. */}
          <Button label="Noch einmal" small onPress={onRetry} />
        </View>
      ) : null}
      {view.mails.length ? (
        groups.map((group) => (
          <RowGroup key={group.label} label={group.label}>
            {group.mails.map((mail) => (
              <MailRow
                key={mail.uid}
                mail={mail}
                today={today}
                grouped={hits === undefined}
                chosen={rows.chosen?.uid === mail.uid && rows.chosen.folder === mail.folder}
                picked={rows.picked ? rows.picked.has(mailKey(mail)) : null}
                split={rows.split}
                actions={rows.actions}
              />
            ))}
          </RowGroup>
        ))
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

const styles = StyleSheet.create({
  list: { gap: SPACE.m },
  problem: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  sentence: { flex: 1 },
});
