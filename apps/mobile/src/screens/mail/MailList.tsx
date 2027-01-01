import type { MailRef } from "@studium-autopilot/uni";
import { Fragment } from "react";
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

/**
 * A folder's mails under their days, or a search's hits as one group: what went wrong, the rows, and the way to older ones. No
 * view around them: every row is a block of the page, which keeps the one being read in its place when new mails come above it
 * (`RowGroup`'s `held`).
 */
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
    <>
      {refused ? (
        <View style={styles.above}>
          <LockCard title="Uni-Postfach" text="" lock="refused" />
        </View>
      ) : null}
      {problem ? (
        <View style={[styles.problem, styles.above]}>
          <Txt variant="meta" tone="warn" style={styles.sentence}>
            {problem}
          </Txt>
          {/* A mouse has no pull; on a phone it says what a pull would do. */}
          <Button label="Noch einmal" small onPress={onRetry} />
        </View>
      ) : null}
      {view.mails.length ? (
        groups.map((group, index) => (
          <Fragment key={group.label}>
            {index > 0 ? <View style={styles.between} /> : null}
            <RowGroup label={group.label} held>
              {group.mails.map((mail) => (
                <MailRow
                  // With its folder: another folder's mail of the same number is another row, which the page must not follow.
                  key={mailKey(mail)}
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
          </Fragment>
        ))
      ) : view.loading === "first" ? (
        <Txt tone="muted">{waiting}</Txt>
      ) : empty && !view.failure ? (
        <EmptyState text={empty} />
      ) : null}
      {view.older !== null && view.mails.length ? (
        <View style={styles.below}>
          <Button label="Ältere laden" busy={view.loading === "more"} onPress={onMore} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  above: { marginBottom: SPACE.m },
  between: { height: SPACE.m },
  below: { marginTop: SPACE.m },
  problem: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  sentence: { flex: 1 },
});
