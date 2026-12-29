import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";

/**
 * Lets the student pick a text file (card text, Anki or Quizlet export) in the Files app and returns its text, or null when
 * cancelled. The only file reads the screens do: the text goes straight to `previewImport`.
 */
export async function pickText(): Promise<{ name: string; text: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["text/*", "public.plain-text", "public.text", "*/*"],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  const text = await new File(asset.uri).text();
  return { name: asset.name, text };
}
