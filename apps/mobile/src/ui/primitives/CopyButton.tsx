import { createContext, useContext, useEffect, useState } from "react";
import { Share, TurboModuleRegistry, type StyleProp, type TurboModule, type ViewStyle } from "react-native";
import { Button } from "./Button";

/** How long the button says "Kopiert" before it offers to copy again. */
const COPIED_MS = 2_000;

export type CopyHandler = (text: string) => Promise<boolean>;

interface ClipboardModule extends TurboModule {
  setString(content: string): void;
}

async function defaultCopy(text: string): Promise<boolean> {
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

const CopyContext = createContext<CopyHandler>(defaultCopy);

/** Lets the app shell supply a platform/harness clipboard implementation without coupling `ui/` to platform modules. */
export const CopyProvider = CopyContext.Provider;

/**
 * "Kopieren" for one short text: a tap copies it and the button says "Kopiert" with a checkmark for two seconds, in its place,
 * so the student sees it worked without a toast over the sheet. VoiceOver hears the new label.
 */
export function CopyButton({ text, style }: { text: string; style?: StyleProp<ViewStyle> }) {
  const copy = useContext(CopyContext);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      label={copied ? "Kopiert" : "Kopieren"}
      icon={copied ? "checkmark" : "doc.on.doc"}
      small
      onPress={() => void copy(text).then(setCopied)}
      style={style}
    />
  );
}
