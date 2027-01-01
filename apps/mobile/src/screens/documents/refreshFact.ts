import type { IsoDate } from "@studium-autopilot/core";
import type { ConnectionsSnapshot } from "../../state/connections";
import { instant } from "../../ui/text";
import { refreshProblemText, refreshRunningText } from "../../runtime/refreshLabels";
import { refreshFiles } from "../../runtime/syncNote";

/**
 * How fresh the data is, as a fact: what a running refresh does ("Lade 3 von 12 …"), the last one's problem, when the last one
 * worked ("Aktualisiert 14:32") or "Noch nicht aktualisiert". The refresh line says it and the module page's ⋯ menu.
 */
export function refreshFact(
  { refresh, uniLogin }: Pick<ConnectionsSnapshot, "refresh" | "uniLogin">,
  today: IsoDate,
): string {
  if (refresh.running && !refresh.silent) return refreshRunningText(refreshFiles(refresh));
  if (refresh.problem) return refreshProblemText(refresh.problem, refresh.closed, uniLogin.interactive);
  return refresh.lastSuccessAt ? `Aktualisiert ${instant(refresh.lastSuccessAt, today)}` : "Noch nicht aktualisiert";
}
