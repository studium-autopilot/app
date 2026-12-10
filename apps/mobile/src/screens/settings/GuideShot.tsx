import { StyleSheet, View } from "react-native";
import { Icon } from "../../ui/Icon";
import { concentric, enclosing, RADIUS } from "../../ui/radius";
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
 * picture and not as a form. The address is the sheet's own, so the student sees exactly what goes where; the places the page's
 * step acts on (`step`) are framed in the accent, the rest drawn plain. Drawn rather than captured: it stays legible in dark mode
 * and at every text size, carries the student's own values, and one changed label is a line in `assistantGuide.ts`.
 * VoiceOver reads it as one image named by its dialog; the page's words say the same.
 */
export function GuideShot({ shot, url, step }: { shot: Shot; url: string; step: number }) {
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
            <Field key={field.label} field={field} url={url} marked={field.step === step} radius={inner} />
          ))}
          {shot.check ? (
            <View style={[styles.line, shot.check.step === step ? [styles.ring, { borderColor: colors.accentText, borderRadius: inner }] : null]}>
              <View style={[styles.box, { backgroundColor: colors.accent, borderRadius: RADIUS.mark }]}>
                <Icon name="checkmark" size={9} color={colors.onAccent} weight="semibold" />
              </View>
              <Txt variant="small" style={styles.grow}>
                {shot.check.label}
              </Txt>
            </View>
          ) : null}
          <View style={[styles.line, styles.end]}>
            <View style={[styles.frame, { borderRadius: enclosing(inner, GAP + RING), borderColor: shot.button.step === step ? colors.accentText : "transparent" }]}>
              <View style={[styles.button, { backgroundColor: colors.accent, borderRadius: inner }]}>
                <Txt variant="label" tone="onAccent">
                  {shot.button.label}
                </Txt>
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function Field({ field, url, marked, radius }: { field: ShotField; url: string; marked: boolean; radius: number }) {
  const { colors } = useTheme();
  const value = typeof field.value === "string" ? field.value : addressLine(url);
  return (
    <View style={styles.field}>
      <Txt variant="small" tone={marked ? "text" : "muted"}>
        {field.label}
      </Txt>
      <View
        style={[
          styles.input,
          { backgroundColor: colors.bg, borderRadius: radius, borderColor: marked ? colors.accentText : colors.border, borderWidth: marked ? 2 : 1 },
        ]}
      >
        <Txt variant="small" tone={marked ? "text" : "muted"} hyphens={false}>
          {value}
        </Txt>
      </View>
    </View>
  );
}

/** The accent's frame round a place the page's step acts on. */
const RING = 2;
/** Between the button and its frame. */
const GAP = 3;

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
  box: { width: 14, height: 14, alignItems: "center", justifyContent: "center" },
  button: { paddingHorizontal: SPACE.m, paddingVertical: 6 },
  ring: { borderWidth: RING, margin: -RING - SPACE.xs, padding: SPACE.xs },
  frame: { borderWidth: RING, padding: GAP, margin: -(RING + GAP) },
});
