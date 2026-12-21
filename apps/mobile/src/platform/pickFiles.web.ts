/**
 * Web export (harness and Windows app; `scripts/web-shot.mjs --files` drives it): the picker of `pickFiles.ts` in a browser.
 * expo-document-picker opens a real file chooser there, whose assets carry the browser's `File`; expo-file-system's `File(uri)`
 * reads nothing on web, so the bytes come from that `File` (or, without one, from the asset's `blob:` address). Same contract
 * as the device's.
 */
import * as DocumentPicker from "expo-document-picker";

export interface PickedFile {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
}

async function bytesOf(asset: DocumentPicker.DocumentPickerAsset): Promise<Uint8Array> {
  const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Lets the student pick files for a new mail and reads them; files over `maxBytes` aren't read and come back in `tooLarge`.
 * Empty when cancelled.
 */
export async function pickFiles(maxBytes: number): Promise<{ files: PickedFile[]; tooLarge: string[] }> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: true });
  if (result.canceled) return { files: [], tooLarge: [] };
  const files: PickedFile[] = [];
  const tooLarge: string[] = [];
  for (const asset of result.assets) {
    if ((asset.size ?? asset.file?.size ?? 0) > maxBytes) {
      tooLarge.push(asset.name);
    } else {
      files.push({
        name: asset.name,
        mimeType: asset.mimeType || "application/octet-stream",
        bytes: await bytesOf(asset),
      });
    }
    // The picker's address for the file isn't needed once read, as the device's cache copy isn't.
    URL.revokeObjectURL(asset.uri);
  }
  return { files, tooLarge };
}

/** Lets the student pick files for "Datei hinzufügen", without reading them: their `blob:` addresses, as the picker gave them. */
export async function pickUploads(): Promise<{ uri: string; name: string }[]> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: true });
  return result.canceled ? [] : result.assets.map((asset) => ({ uri: asset.uri, name: asset.name }));
}
