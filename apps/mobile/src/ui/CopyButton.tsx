import { useEffect, useState } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Button } from "./Button";
import { copyText } from "./copyText";

/** How long the button says "Kopiert" before it offers to copy again. */
const COPIED_MS = 2_000;

/**
 * "Kopieren" for one short text: a tap copies it and the button says "Kopiert" with a checkmark for two seconds, in its place,
 * so the student sees it worked without a toast over the sheet. VoiceOver hears the new label.
 */
export function CopyButton({ text, label = "Kopieren", style }: { text: string; label?: string; style?: StyleProp<ViewStyle> }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      label={copied ? "Kopiert" : label}
      icon={copied ? "checkmark" : "doc.on.doc"}
      small
      onPress={() => void copyText(text).then(setCopied)}
      style={style}
    />
  );
}
