import { useActions, useSnapshot } from "../../state/store";

/**
 * Pull to refresh of ILIAS and Alma on a page: `<Screen {...useRefresh()}>`. The refresh shows in the sync note beside ≡ (`noted`),
 * so the pull's spinner only answers the finger and folds once the note is up (`noteUp`: a pull that waits for a run to end first,
 * the first start's central data or a round of the background task, keeps it until its own run starts; `pullPhase.ts`).
 * `documents`: the Unterlagen alone (Studium and a module's page). Without a stored Uni-Login a page that only refreshes the
 * Unterlagen can't be pulled (`needsLogin`).
 */
export function useRefresh(scope: "all" | "documents" = "all", needsLogin = false) {
  const actions = useActions();
  const { connections } = useSnapshot();
  const { running, watched } = connections.refresh;
  if (needsLogin && !connections.uniLogin.stored) return { onRefresh: undefined, noted: false, noteUp: false };
  return { onRefresh: () => actions.refresh(scope), noted: true, noteUp: running && watched };
}
