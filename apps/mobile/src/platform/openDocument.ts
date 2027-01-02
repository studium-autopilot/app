import { File } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Linking } from "react-native";
import { shareTogether } from "../native/documentFiles";
import { shareSheets } from "./shareSheets";

/**
 * What opening a document came to: the viewer (or the share sheet) is up; the file isn't on the device; nothing here can show
 * it; or another document's viewer was still coming up, so this one didn't open.
 */
export type OpenResult = "opened" | "missing" | "unsupported" | "busy";

let opening: { uri: string; result: Promise<OpenResult> } | null = null;

/**
 * Opens a downloaded document in the system viewer (QuickLook through expo-file-system; its share button reaches GoodNotes); the
 * share sheet is the fallback for files the viewer can't show. Resolves once the viewer is up. A second call before then joins
 * the first when it is for the same file and is "busy" for another: expo-file-system would queue a second viewer behind it, and
 * the first's answer said a file was opened that never was (a second new file was marked seen).
 */
export function openDocument(uri: string): Promise<OpenResult> {
  if (opening) return opening.uri === uri ? opening.result : Promise.resolve("busy");
  const result = show(uri).finally(() => {
    opening = null;
  });
  opening = { uri, result };
  return result;
}

async function show(uri: string): Promise<OpenResult> {
  const file = new File(uri);
  if (!file.exists) return "missing";
  if (await File.canPreview(file)) {
    try {
      await file.preview();
      return "opened";
    } catch (error) {
      // Opened elsewhere a moment ago: that viewer is up.
      if (String((error as { code?: unknown } | null)?.code).includes("PREVIEW_IN_PROGRESS")) return "opened";
    }
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri);
    return "opened";
  }
  if (await Linking.canOpenURL(uri)) {
    await Linking.openURL(uri);
    return "opened";
  }
  return "unsupported";
}

/** Whether several documents go in one sheet (`shareSheets`). */
export const sharesTogether = (): boolean => shareTogether !== null;

/** Shares several documents: in one sheet where the binary can, else one sheet after the other (`shareSheets`). */
export async function shareDocuments(uris: readonly string[]): Promise<number> {
  let shared = 0;
  for (const sheet of shareSheets(uris, sharesTogether())) {
    if (sheet.length > 1 && shareTogether) await shareTogether(sheet);
    else if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(sheet[0] ?? "");
    else break;
    shared += sheet.length;
  }
  return shared;
}
