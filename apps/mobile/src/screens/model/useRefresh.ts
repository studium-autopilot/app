import { useRef } from "react";
import { shallowEqual, useActions, useSnapshotReader, useSnapshotSelector } from "../../state/store";
import { noteTells } from "../../runtime/syncNote";

/**
 * Pull to refresh of ILIAS and Alma on a page: `<Screen {...useRefresh()}>`. The refresh shows in the sync note at the bottom (`noted`),
 * so the pull's spinner only answers the finger and folds once the note is up (`noteUp`: a pull that waits for a run to end first,
 * the first start's central data or a round of the background task, keeps it until its own run starts; `pullPhase.ts`). Whether
 * the note told a pull's ending is read from the store as the pull began and ended (`noteTold`, `noteTells`).
 * `documents`: the Unterlagen alone (Studium and a module's page). Without a stored Uni-Login a page that only refreshes the
 * Unterlagen can't be pulled (`needsLogin`).
 */
export function useRefresh(scope: "all" | "documents" = "all", needsLogin = false) {
  const actions = useActions();
  const read = useSnapshotReader();
  const told = useRef(true);
  const { running, watched, stored } = useSnapshotSelector(
    (s) => ({
      running: s.connections.refresh.running,
      watched: s.connections.refresh.watched,
      stored: s.connections.uniLogin.stored,
    }),
    shallowEqual,
  );
  if (needsLogin && !stored) return { onRefresh: undefined, noted: false, noteUp: false };
  const onRefresh = async () => {
    const at = read().connections.refresh;
    try {
      return await actions.account.refresh(scope);
    } finally {
      told.current = noteTells(at, read().connections.refresh);
    }
  };
  return { onRefresh, noted: true, noteUp: running && watched, noteTold: () => told.current };
}
