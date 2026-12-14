import { useActions, useSnapshot } from "../../state/store";

/**
 * Pull to refresh of ILIAS and Alma on a page: `<Screen {...useRefresh()}>`. The refresh shows in the sync note beside ≡ from its
 * start (`noted`), so the pull's spinner only answers the finger (`pullPhase.ts`). `documents`: the Unterlagen alone (Studium and a
 * module's page). Without a stored Uni-Login a page that only refreshes the Unterlagen can't be pulled (`needsLogin`).
 */
export function useRefresh(scope: "all" | "documents" = "all", needsLogin = false) {
  const actions = useActions();
  const { connections } = useSnapshot();
  if (needsLogin && !connections.uniLogin.stored) return { onRefresh: undefined, noted: false };
  return { onRefresh: () => actions.refresh(scope), noted: true };
}
