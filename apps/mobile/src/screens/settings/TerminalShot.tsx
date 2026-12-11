import { Platform, StyleSheet, View } from "react-native";
import { CopyButton } from "../../ui/CopyButton";
import { concentric, RADIUS } from "../../ui/radius";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { terminalCommandLine } from "./assistantSteps";

/** The system's own fixed-width face: a command reads as one, and the student sees each space they must type. */
const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Consolas, monospace" });

/**
 * The terminal a Claude Code or Codex step shows: a window drawn as `GuideShot` draws a dialog, holding the step's one command
 * with its own Kopieren, since the student copies it across to the computer. Unlike a dialog's picture it is no image: VoiceOver
 * reads the command and reaches the button. The address in a command breaks only where `addressLine` lets it; what is copied is
 * the command itself.
 */
export function TerminalShot({ command, url }: { command: string; url: string }) {
  const { colors } = useTheme();
  const radius = concentric(RADIUS.card, SPACE.m, RADIUS.control);
  return (
    <View style={[styles.backdrop, { backgroundColor: colors.surface2 }]}>
      <View style={[styles.window, { backgroundColor: colors.card, borderColor: colors.borderStrong, borderRadius: radius }]}>
        <View style={[styles.bar, { borderBottomColor: colors.border }]} importantForAccessibility="no-hide-descendants">
          <Txt variant="small" tone="muted">
            Terminal
          </Txt>
        </View>
        <View style={styles.body}>
          <Txt variant="small" selectable hyphens={false} style={{ fontFamily: MONO }}>
            {terminalCommandLine(command, url)}
          </Txt>
          <CopyButton text={command} style={styles.copy} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { borderRadius: RADIUS.card, padding: SPACE.m },
  window: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  bar: { alignItems: "center", paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  body: { padding: SPACE.m, gap: SPACE.s },
  copy: { alignSelf: "flex-end" },
});
