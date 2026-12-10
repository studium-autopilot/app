import { StyleSheet, View } from "react-native";
import { Icon } from "../../ui/Icon";
import { concentric, RADIUS } from "../../ui/radius";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import type { Shot, ShotField } from "./assistantGuide";
import { addressLine } from "./sourceText";

/** The window's corner inside the backdrop: concentric with it, but never squarer than a control's. */
function windowRadius(pad: number): number {
  return concentric(RADIUS.card, pad, RADIUS.control);
}

/**
 * The setup guide's screenshot: the assistant's dialog drawn small in the app's own colours, on a backdrop so it reads as a
 * picture and not as a form. The address and the code are the sheet's own, so the student sees exactly what goes where; the
 * places to act carry the number of the step below that says so (`StepMark`). Drawn rather than captured: it stays legible in
 * dark mode and at every text size, carries the student's own values, and one changed label is a line in `assistantGuide.ts`.
 * VoiceOver reads it as one image named by its dialog; the steps under it say the same in words.
 */
export function GuideShot({ shot, url, code }: { shot: Shot; url: string; code: string }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const radius = windowRadius(pad);
  const inner = concentric(radius, pad, RADIUS.chip);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Bild: „${shot.title}“ auf ${shot.host}`}
      style={[styles.backdrop, { backgroundColor: colors.surface2, padding: pad }]}
    >
      <View style={[styles.window, { backgroundColor: colors.card, borderColor: colors.borderStrong, borderRadius: radius }]}>
        <View style={[styles.bar, { borderBottomColor: colors.border }]}>
          <View style={[styles.host, { backgroundColor: colors.bg }]}>
            <Icon name="lock.fill" size={10} color={colors.faint} />
            <Txt variant="small" tone="muted" hyphens={false}>
              {shot.host}
            </Txt>
          </View>
        </View>
        <View style={[styles.body, { padding: pad }]}>
          <Txt variant="label">{shot.title}</Txt>
          {shot.fields.map((field) => (
            <Field key={field.label} field={field} url={url} code={code} radius={inner} />
          ))}
          {shot.check ? (
            <View style={styles.line}>
              <View style={[styles.box, { backgroundColor: colors.accent, borderRadius: RADIUS.mark }]}>
                <Icon name="checkmark" size={9} color={colors.onAccent} weight="semibold" />
              </View>
              <Txt variant="small" style={styles.grow}>
                {shot.check.label}
              </Txt>
              {shot.check.mark ? <StepMark n={shot.check.mark} small /> : null}
            </View>
          ) : null}
          <View style={[styles.line, styles.end]}>
            {shot.button.mark ? <StepMark n={shot.button.mark} small /> : null}
            <View style={[styles.button, { backgroundColor: colors.accent, borderRadius: inner }]}>
              <Txt variant="label" tone="onAccent">
                {shot.button.label}
              </Txt>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function Field({ field, url, code, radius }: { field: ShotField; url: string; code: string; radius: number }) {
  const { colors } = useTheme();
  const value = typeof field.value === "string" ? field.value : field.value.kind === "url" ? addressLine(url) : code;
  const marked = field.mark !== undefined;
  const isCode = typeof field.value !== "string" && field.value.kind === "code";
  return (
    <View style={styles.field}>
      <View style={styles.line}>
        <Txt variant="small" tone="muted" style={styles.grow}>
          {field.label}
        </Txt>
        {field.mark ? <StepMark n={field.mark} small /> : null}
      </View>
      <View
        style={[
          styles.input,
          { backgroundColor: colors.bg, borderRadius: radius, borderColor: marked ? colors.accentText : colors.border, borderWidth: marked ? 2 : 1 },
        ]}
      >
        <Txt variant={isCode ? "label" : "small"} tabular={isCode} hyphens={false} style={isCode ? styles.code : null}>
          {value}
        </Txt>
      </View>
    </View>
  );
}

/** A step's number in a disc: on the picture where the step acts, and before the step's words under it. */
export function StepMark({ n, small = false }: { n: number; small?: boolean }) {
  const { colors } = useTheme();
  const size = small ? MARK_SMALL : MARK;
  return (
    <View style={[styles.mark, { width: size, height: size, backgroundColor: colors.accent }]} importantForAccessibility="no-hide-descendants">
      <Txt variant={small ? "small" : "label"} tone="onAccent" tabular>
        {String(n)}
      </Txt>
    </View>
  );
}

const MARK = 24;
const MARK_SMALL = 18;

const styles = StyleSheet.create({
  backdrop: { borderRadius: RADIUS.card },
  window: { borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  bar: { alignItems: "center", paddingVertical: SPACE.s, borderBottomWidth: StyleSheet.hairlineWidth },
  host: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, paddingHorizontal: SPACE.m, paddingVertical: 2, borderRadius: RADIUS.pill },
  body: { gap: SPACE.m },
  field: { gap: SPACE.xs },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  grow: { flexShrink: 1, flexGrow: 1 },
  end: { justifyContent: "flex-end" },
  input: { paddingHorizontal: SPACE.s, paddingVertical: 6 },
  code: { letterSpacing: 1.5 },
  box: { width: 14, height: 14, alignItems: "center", justifyContent: "center" },
  button: { paddingHorizontal: SPACE.m, paddingVertical: 6 },
  mark: { borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
});
