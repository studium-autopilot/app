import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

/**
 * A text as a file to the system's share sheet (a deck for a fellow student or Anki). The file is a copy made for this sheet, so
 * it lies in the cache, which the system empties. False where there is no share sheet.
 */
export async function shareTextFile(name: string, text: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const folder = new Directory(Paths.cache, "weitergeben");
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, name);
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: "text/plain", UTI: "public.plain-text", dialogTitle: name });
  return true;
}
