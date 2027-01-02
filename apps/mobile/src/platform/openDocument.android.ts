import { openInApp, shareTogether } from "../native/documentFiles.android";
import type { OpenResult } from "./openDocument";

export type { OpenResult } from "./openDocument";

let opening: { uri: string; result: Promise<OpenResult> } | null = null;

/**
 * Android's `openDocument` (`openDocument.ts` on iOS, where QuickLook shows it): the file opens in the app the student picks or
 * set for its type, by its own content URI, in place (`openInApp`). A document of the student's folder is the file the Files app
 * shows; an app may save into it as QuickLook's markup does on iOS. "unsupported" when no app on the device opens the type, which
 * the screens say; there is no share sheet in its place, so the student is told rather than shown a list of apps that can't open
 * it either. A second tap while the first is on its way joins it for the same file and is "busy" for another, as on iOS.
 */
export function openDocument(uri: string): Promise<OpenResult> {
  if (opening) return opening.uri === uri ? opening.result : Promise.resolve("busy");
  const result = (openInApp ? openInApp(uri) : Promise.resolve<OpenResult>("unsupported")).finally(() => {
    opening = null;
  });
  opening = { uri, result };
  return result;
}

export const sharesTogether = (): boolean => shareTogether !== null;

/**
 * Shares the documents in one share sheet (`ACTION_SEND_MULTIPLE` with every URI and its read grant), one document too: Android
 * has no older binary that shares one at a time. Resolves to how many went into the sheet.
 */
export async function shareDocuments(uris: readonly string[]): Promise<number> {
  if (!shareTogether || uris.length === 0) return 0;
  return (await shareTogether(uris)) ? uris.length : 0;
}
