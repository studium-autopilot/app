import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";

export interface PickedFile {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

/**
 * Lets the student pick files in the Files app (any folder, the app's own included) for a new mail and reads them; files over
 * `maxBytes` aren't read and come back in `tooLarge`. Empty when cancelled.
 */
export async function pickFiles(maxBytes: number): Promise<{ files: PickedFile[]; tooLarge: string[] }> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: true });
  if (result.canceled) return { files: [], tooLarge: [] };
  const files: PickedFile[] = [];
  const tooLarge: string[] = [];
  for (const asset of result.assets) {
    const file = new File(asset.uri);
    if ((asset.size ?? file.size) > maxBytes) {
      tooLarge.push(asset.name);
      continue;
    }
    files.push({ name: asset.name, mimeType: asset.mimeType ?? "application/octet-stream", bytes: await file.bytes() });
    // The picker's copy in the cache isn't needed once read.
    try {
      file.delete();
    } catch {
      // Already gone; the cache is the system's to clear.
    }
  }
  return { files, tooLarge };
}

/**
 * Lets the student pick files in the Files app (Mail's saved attachments, a scan, any folder) for "Datei hinzufügen", without
 * reading them: the picker's copies in Caches move into the module's folder as they are, however large. Empty when cancelled.
 */
export async function pickUploads(): Promise<{ uri: string; name: string }[]> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: true });
  return result.canceled ? [] : result.assets.map((asset) => ({ uri: asset.uri, name: asset.name }));
}
