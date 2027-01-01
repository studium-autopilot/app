/** What a folder shows is read again when the student opens it, by a short document sync of its own when none runs. */
import { syncDocuments, type IliasClient, type SyncReport } from "@studium-autopilot/uni";
import { refreshDocumentsView, settleContainer, syncDeps } from "./documents";
import { storageInPlace } from "./documentStorage";
import type { Runtime } from "./runtime";

/** Long enough for an opened folder's page and the usual new file; anything bigger comes with the next refresh or a tap. */
const OPENED_BUDGET_MS = 20_000;

/**
 * The student opened these folders: what they show is read again unless that was just now. A running sync reads them next;
 * without one, or for what it left, a short sync of their own does. Nothing on the screen says so, and the screens are built again
 * only when something is new, or a file the student deleted in the Files app is to be loaded by the next tap. Resolves with
 * whether a file was loaded.
 */
export async function visitFolders(rt: Runtime, client: IliasClient, folders: readonly string[]): Promise<boolean> {
  const { opened, visits } = rt.docs;
  // Each visit is its own, also when a page hands over the same list twice.
  const visit = [...folders];
  visits.add(visit);
  for (const folder of folders) opened.add(folder);
  let report: SyncReport | null;
  try {
    report = await rt.docs.syncs(() => readOpened(rt, client));
  } finally {
    visits.delete(visit);
    // Not read (no connection, a pause ILIAS asked for, an error): the next refresh's own order holds again, unless another visit
    // still waits to read it.
    const wanted = new Set([...visits].flat());
    for (const folder of folders) if (!wanted.has(folder)) opened.delete(folder);
  }
  if (!report || report.changed + report.downloaded + report.deletedByStudent === 0) return false;
  await refreshDocumentsView(rt);
  rt.changed();
  return report.downloaded > 0;
}

/**
 * Every sync counts a missing file as deleted by the student, so this one makes sure first, as a refresh does, that the files are
 * where they were last checked. Bringing them somewhere else can take minutes and stays with the refresh.
 */
async function readOpened(rt: Runtime, client: IliasClient): Promise<SyncReport | null> {
  if (!rt.docs.opened.size || !(await storageInPlace(rt))) return null;
  if (!(await settleContainer(rt))) return null;
  return syncDocuments({ ...syncDeps(rt, client), budget: { ms: OPENED_BUDGET_MS }, openedOnly: true });
}
