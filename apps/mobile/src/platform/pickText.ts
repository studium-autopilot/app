import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";

/**
 * Lets the student pick a text file (card text, Anki or Quizlet export) in the Files app and returns its text, or null when
 * cancelled. The only file reads the screens do: the text goes straight to `previewImport` or `previewObsidianImport`.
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

/** Several text files at once (an Obsidian vault's deck notes and review logs); empty when cancelled. */
export async function pickTexts(): Promise<{ name: string; text: string }[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["text/*", "public.plain-text", "public.text", "*/*"],
    copyToCacheDirectory: true,
    multiple: true,
  });
  if (result.canceled) return [];
  return Promise.all(
    result.assets.map(async (asset) => ({ name: asset.name, text: await new File(asset.uri).text() })),
  );
}
