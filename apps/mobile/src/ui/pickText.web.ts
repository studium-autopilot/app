/**
 * Web export (harness and Windows app; `scripts/web-shot.mjs --files` drives it): the picker of `pickText.ts` in a browser.
 * expo-document-picker opens a real file chooser there, whose assets carry the browser's `File`; expo-file-system's `File(uri)`
 * reads nothing on web, so the text comes from that `File` (or, without one, from the asset's `blob:` address). Same contract
 * as the device's.
 */
import * as DocumentPicker from "expo-document-picker";

const TYPES = ["text/*", "public.plain-text", "public.text", "*/*"];

async function textOf(asset: DocumentPicker.DocumentPickerAsset): Promise<{ name: string; text: string }> {
  const blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  const text = await blob.text();
  // The picker's address for the file isn't needed once read, as the device's cache copy isn't.
  URL.revokeObjectURL(asset.uri);
  return { name: asset.name, text };
}

/** Lets the student pick a text file (card text, Anki or Quizlet export) and returns its text, or null when cancelled. */
export async function pickText(): Promise<{ name: string; text: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  return asset ? textOf(asset) : null;
}

/** Several text files at once (an Obsidian vault's deck notes and review logs); empty when cancelled. */
export async function pickTexts(): Promise<{ name: string; text: string }[]> {
  const result = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: true });
  return result.canceled ? [] : Promise.all(result.assets.map(textOf));
}
