import { StyleSheet, View } from "react-native";
import { concentric, enclosing, Icon, RADIUS, SPACE, Txt, useTheme } from "../../ui";
import type { FormShot, MenuShot, MenuShotItem, Shot, ShotField } from "./assistantShots";
import { addressLine } from "./sourceText";

/** Compact frame padding inside the backdrop and window so the mockup reads as a crisp miniature without pushing a sheet to scroll. */
const SHOT_PAD = SPACE.s;

/** The window's corner inside the backdrop: concentric with it, never squarer than a control's. */
const WINDOW_RADIUS = concentric(RADIUS.card, SHOT_PAD, RADIUS.control);
/** Inner control corners inside the window, concentric with the window. */
const INNER_RADIUS = concentric(WINDOW_RADIUS, SHOT_PAD, RADIUS.chip);

/**
 * The setup guide's schematic screenshot: the assistant's menu or dialog drawn small in the app's own colours, on a backdrop so
 * it reads as a picture and not as a live control. The places the page's step acts on are framed in the accent, the rest drawn
 * plain. Drawn rather than captured: it stays legible in dark mode and at every text size, carries the student's own values, and
 * one changed label is a line in `assistantShots.ts`. VoiceOver reads it as one image named by its view; the page's words say the
 * same.
 */
export function GuideShot({ shot, url, step }: { shot: Shot; url: string; step: number }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Bild: „${shot.title}“ auf ${shot.host}`}
      style={[styles.backdrop, { backgroundColor: colors.surface2 }]}
    >
      <View style={[styles.window, { backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
        <View style={[styles.bar, { borderBottomColor: colors.border }]}>
          <View style={[styles.host, { backgroundColor: colors.bg }]}>
            <Icon name="lock.fill" size={10} color={colors.faint} />
            <Txt variant="small" tone="muted" hyphens={false}>
              {shot.host}
            </Txt>
          </View>
        </View>
        <View style={styles.body}>
          {shot.kind === "form" ? <FormBody shot={shot} url={url} step={step} /> : <MenuBody shot={shot} />}
        </View>
      </View>
    </View>
  );
}

function FormBody({ shot, url, step }: { shot: FormShot; url: string; step: number }) {
  const { colors } = useTheme();
  return (
    <>
      <Txt variant="label">{shot.title}</Txt>
      {shot.fields.map((field) => (
        <Field key={field.label} field={field} url={url} marked={field.step === step} />
      ))}
      {shot.check && (shot.check.step === undefined || shot.check.step <= step) ? (
        <View
          style={[
            styles.line,
            shot.check.step === step
              ? [styles.ring, { borderColor: colors.accentText, borderRadius: INNER_RADIUS }]
              : null,
          ]}
        >
          <View style={[styles.box, { backgroundColor: colors.accent, borderRadius: RADIUS.mark }]}>
            <Icon name="checkmark" size={9} color={colors.onAccent} weight="semibold" />
          </View>
          <Txt variant="small" style={styles.grow}>
            {shot.check.label}
          </Txt>
        </View>
      ) : null}
      <View style={[styles.line, styles.end]}>
        <View
          style={[
            styles.frame,
            {
              borderRadius: enclosing(INNER_RADIUS, GAP + RING),
              borderColor: shot.button.step === step ? colors.accentText : "transparent",
            },
          ]}
        >
          <View style={[styles.button, { backgroundColor: colors.accent, borderRadius: INNER_RADIUS }]}>
            <Txt variant="label" tone="onAccent">
              {shot.button.label}
            </Txt>
          </View>
        </View>
      </View>
    </>
  );
}

function MenuBody({ shot }: { shot: MenuShot }) {
  const { colors } = useTheme();
  const popoverItemRadius = concentric(INNER_RADIUS, SPACE.xs, RADIUS.mark);
  return (
    <>
      <View style={styles.menuHead}>
        <Txt variant="label" style={styles.grow}>
          {shot.title}
        </Txt>
        {shot.headerAction ? (
          <View
            style={[
              styles.actionFrame,
              {
                borderRadius: enclosing(ACTION_SIZE / 2, GAP + RING),
                borderColor: shot.headerAction.marked ? colors.accentText : "transparent",
              },
            ]}
          >
            <View
              style={[
                styles.actionBtn,
                {
                  backgroundColor: shot.headerAction.marked ? colors.accentSoft : colors.bg,
                  borderColor: colors.border,
                },
              ]}
            >
              <Txt variant="label" tone={shot.headerAction.marked ? "accentText" : "muted"} hyphens={false}>
                {shot.headerAction.label}
              </Txt>
            </View>
          </View>
        ) : null}
      </View>
      {shot.popover ? (
        <View style={[styles.popover, { backgroundColor: colors.surface2, borderColor: colors.borderStrong }]}>
          {shot.popover.map((item) => (
            <MenuItem key={item.label} item={item} radius={popoverItemRadius} />
          ))}
        </View>
      ) : null}
      <View style={styles.menuRows}>
        {shot.rows.map((item) => (
          <MenuItem key={item.label} item={item} radius={INNER_RADIUS} />
        ))}
      </View>
    </>
  );
}

function MenuItem({ item, radius }: { item: MenuShotItem; radius: number }) {
  const { colors } = useTheme();
  const marked = item.marked === true;
  return (
    <View
      style={[
        styles.menuRow,
        {
          backgroundColor: marked ? colors.accentSoft : colors.bg,
          borderRadius: radius,
          borderColor: marked ? colors.accentText : colors.border,
          borderWidth: marked ? RING : 1,
        },
      ]}
    >
      {item.icon ? <Icon name={item.icon} size={12} color={marked ? colors.accentText : colors.muted} /> : null}
      <Txt
        variant="small"
        tone={marked ? "text" : "muted"}
        weight={marked ? "semibold" : undefined}
        style={styles.grow}
      >
        {item.label}
      </Txt>
      {item.chevron ? <Icon name="chevron.right" size={10} color={marked ? colors.accentText : colors.faint} /> : null}
    </View>
  );
}

function Field({ field, url, marked }: { field: ShotField; url: string; marked: boolean }) {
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
          {
            backgroundColor: colors.bg,
            borderRadius: INNER_RADIUS,
            borderColor: marked ? colors.accentText : colors.border,
            borderWidth: marked ? RING : 1,
          },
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
/** Between a control and its accent frame. */
const GAP = 2;
/** Size of the circular header action button (`+`). */
const ACTION_SIZE = 24;

const styles = StyleSheet.create({
  backdrop: { borderRadius: RADIUS.card, padding: SHOT_PAD },
  window: { borderRadius: WINDOW_RADIUS, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  bar: { alignItems: "center", paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  host: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.xs,
    paddingHorizontal: SPACE.m,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  body: { paddingHorizontal: SPACE.m, paddingVertical: SHOT_PAD, gap: 6 },
  field: { gap: 2 },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  grow: { flexShrink: 1, flexGrow: 1 },
  end: { justifyContent: "flex-end", marginTop: 2 },
  input: { paddingHorizontal: SPACE.s, paddingVertical: 4 },
  box: { width: 14, height: 14, alignItems: "center", justifyContent: "center" },
  button: { paddingHorizontal: SPACE.m, paddingVertical: 4 },
  ring: { borderWidth: RING, margin: -RING - SPACE.xs, padding: SPACE.xs },
  frame: { borderWidth: RING, padding: GAP, margin: -(RING + GAP) },
  menuHead: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  actionFrame: { borderWidth: RING, padding: GAP, margin: -(RING + GAP) },
  actionBtn: {
    width: ACTION_SIZE,
    height: ACTION_SIZE,
    borderRadius: ACTION_SIZE / 2,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  popover: {
    alignSelf: "flex-end",
    maxWidth: "100%",
    borderRadius: INNER_RADIUS,
    borderWidth: 1,
    padding: SPACE.xs,
    gap: SPACE.xs,
  },
  menuRows: { gap: SPACE.xs },
  menuRow: { flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingHorizontal: SPACE.s, paddingVertical: 5 },
});
