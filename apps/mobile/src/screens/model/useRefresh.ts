import { useActions, useSnapshot } from "../../state/store";

/**
 * Pull to refresh of ILIAS and Alma on a page: `<Screen {...useRefresh()}>`. The spinner runs till the refresh reached one of
 * them or ended (`Screen`'s `onRefresh` and `connected`); the sync note shows the rest. `documents`: the Unterlagen alone (Studium
 * and a module's page). Without a stored Uni-Login a page that only refreshes the Unterlagen can't be pulled (`needsLogin`).
 */
export function useRefresh(scope: "all" | "documents" = "all", needsLogin = false) {
  const actions = useActions();
  const { connections } = useSnapshot();
  const { running, connected } = connections.refresh;
  if (needsLogin && !connections.uniLogin.stored) return { onRefresh: undefined, connected: false };
  return { onRefresh: () => actions.refresh(scope), connected: running && connected };
}
