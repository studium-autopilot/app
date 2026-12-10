import { Platform, StyleSheet, View } from "react-native";
import { CopyButton } from "../../ui/CopyButton";
import { concentric, RADIUS } from "../../ui/radius";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { StepMark } from "./GuideShot";
import { addressLine } from "./sourceText";

/** The system's own fixed-width face: a command reads as one, and the student sees each space they must type. */
const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Consolas, monospace" });

/**
 * The terminal a Claude Code or Codex guide shows: a window drawn as `GuideShot` draws a dialog, holding the commands to type,
 * each led by the number of its step and with its own Kopieren, since the student copies them one by one across to the
 * computer. Unlike a dialog's picture it is no image: VoiceOver reads each command and reaches each button. The address in a
 * command breaks only where `addressLine` lets it; what is copied is the command itself.
 */
export function TerminalShot({ commands, url }: { commands: readonly string[]; url: string }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const radius = concentric(RADIUS.card, pad, RADIUS.control);
  return (
    <View style={[styles.backdrop, { backgroundColor: colors.surface2, padding: pad }]}>
      <View style={[styles.window, { backgroundColor: colors.card, borderColor: colors.borderStrong, borderRadius: radius }]}>
        <View style={[styles.bar, { borderBottomColor: colors.border }]} importantForAccessibility="no-hide-descendants">
          <Txt variant="small" tone="muted">
            Terminal
          </Txt>
        </View>
        <View style={[styles.body, { padding: pad }]}>
          {commands.map((command, i) => (
            <View key={command} style={styles.command}>
              <View style={styles.line}>
                <StepMark n={i + 1} small />
                <Txt variant="small" selectable hyphens={false} style={[styles.text, { fontFamily: MONO }]}>
                  {`$ ${command.replace(url, addressLine(url))}`}
                </Txt>
              </View>
              <CopyButton text={command} style={styles.copy} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { borderRadius: RADIUS.card },
  window: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  bar: { alignItems: "center", paddingVertical: SPACE.s, borderBottomWidth: StyleSheet.hairlineWidth },
  body: { gap: SPACE.l },
  command: { gap: SPACE.s },
  line: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.s },
  text: { flexShrink: 1, flexGrow: 1 },
  copy: { alignSelf: "flex-end" },
});
