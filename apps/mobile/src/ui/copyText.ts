import { Share, TurboModuleRegistry, type TurboModule } from "react-native";

/** React Native's own clipboard module (`RCTClipboard`), linked in every build: its JavaScript wrapper left the core, the module didn't. */
interface ClipboardModule extends TurboModule {
  setString(content: string): void;
}

/**
 * A short text to the clipboard in one tap: the AI connector's address and pairing code, pasted into an assistant. Universal
 * Clipboard takes it on to a Mac. Through React Native's built-in module, so it needs no native dependency and ships in an
 * update; where a build lacks it, the share sheet, whose "Kopieren" does the same in a second tap. True when it was copied.
 */
export async function copyText(text: string): Promise<boolean> {
  const clipboard = TurboModuleRegistry.get<ClipboardModule>("Clipboard");
  if (clipboard) {
    clipboard.setString(text);
    return true;
  }
  try {
    await Share.share({ message: text });
  } catch {
    // Closed without a choice, or no share sheet: nothing to do.
  }
  return false;
}
