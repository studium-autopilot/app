import { StyleSheet, View } from "react-native";
import {
  AreaHead,
  Card,
  CATEGORY_COLOURS,
  concentric,
  enclosing,
  ICON,
  Icon,
  moduleColour,
  RADIUS,
  SPACE,
  Txt,
  useTheme,
  type Category,
  type TextVariant,
} from "../../ui";

const PALETTE_SWATCHES = [
  ["bg", "Seite"],
  ["card", "Karte"],
  ["surface2", "Fläche 2"],
  ["text", "Text"],
  ["muted", "Leise"],
  ["accent", "Akzent"],
  ["accentText", "Akzent-Text"],
  ["selection", "Auswahl"],
  ["good", "Gut"],
  ["warn", "Warnung"],
  ["bad", "Kritisch"],
  ["info", "Info"],
] as const;

const CATEGORIES: readonly { key: Category; label: string }[] = [
  { key: "teaching", label: "Lehre" },
  { key: "exam", label: "Prüfung" },
  { key: "deadline", label: "Frist" },
  { key: "learning", label: "Lernen" },
  { key: "documents", label: "Unterlagen" },
  { key: "neutral", label: "Neutral" },
];

const TYPE_SAMPLES: readonly { variant: TextVariant; label: string }[] = [
  { variant: "title", label: "Seitentitel (title)" },
  { variant: "section", label: "Abschnitt (section)" },
  { variant: "area", label: "Bereichskopf (area)" },
  { variant: "metric", label: "1,7 · Kennzahl (metric)" },
  { variant: "rowTitle", label: "Zeilentitel (rowTitle)" },
  { variant: "body", label: "Fließtext (body)" },
  { variant: "meta", label: "Begleitzeile (meta)" },
  { variant: "label", label: "Steuerelement (label)" },
  { variant: "caps", label: "GRUPPENKOPF (caps)" },
  { variant: "small", label: "Fußnote und Skala (small)" },
];

const ICON_SIZES = [
  ["inline", ICON.inline],
  ["chevron", ICON.chevron],
  ["symbol", ICON.symbol],
  ["row", ICON.row],
  ["bar", ICON.bar],
  ["check", ICON.check],
  ["hero", ICON.hero],
] as const;

export function TokensSection() {
  const theme = useTheme();
  const { colors, look } = theme;
  const categories = CATEGORY_COLOURS[look];

  return (
    <View style={styles.section}>
      <AreaHead>Tokens</AreaHead>
      <Card label="Farbpalette">
        <View style={styles.swatchGrid}>
          {PALETTE_SWATCHES.map(([key, label]) => (
            <View key={key} style={styles.swatchItem}>
              <View style={[styles.swatchBox, { backgroundColor: colors[key], borderColor: colors.borderStrong }]} />
              <Txt variant="small" tone="muted">
                {label}
              </Txt>
            </View>
          ))}
        </View>
        <Txt variant="caps" tone="muted">
          Kategorien & Module
        </Txt>
        <View style={styles.swatchGrid}>
          {CATEGORIES.map(({ key, label }) => (
            <View key={key} style={styles.swatchItem}>
              <View
                style={[styles.swatchBox, { backgroundColor: categories[key], borderColor: colors.borderStrong }]}
              />
              <Txt variant="small" tone="muted">
                {label}
              </Txt>
            </View>
          ))}
          {[1, 2, 3, 4, 5, 6].map((index) => (
            <View key={index} style={styles.swatchItem}>
              <View
                style={[
                  styles.swatchBox,
                  { backgroundColor: moduleColour(look, index), borderColor: colors.borderStrong },
                ]}
              />
              <Txt variant="small" tone="muted">
                {`Modul ${index}`}
              </Txt>
            </View>
          ))}
        </View>
      </Card>

      <Card label="Typografie & Gewichte">
        <View style={styles.typeStack}>
          {TYPE_SAMPLES.map(({ variant, label }) => (
            <Txt key={variant} variant={variant}>
              {label}
            </Txt>
          ))}
          <View style={styles.rowWrap}>
            <Txt variant="body" weight="regular">
              Regular
            </Txt>
            <Txt variant="body" weight="medium">
              Medium
            </Txt>
            <Txt variant="body" weight="semibold">
              Semibold
            </Txt>
          </View>
        </View>
      </Card>

      <Card label="Radien & Symbolgrößen">
        <View style={styles.rowWrap}>
          <View style={[styles.outerCorner, { borderColor: colors.borderStrong, backgroundColor: colors.surface2 }]}>
            <View style={[styles.innerCorner, { borderColor: colors.accentText, backgroundColor: colors.card }]}>
              <Txt variant="small" tone="muted">
                concentric
              </Txt>
            </View>
          </View>
          <View style={[styles.enclosingFrame, { borderColor: colors.borderStrong, backgroundColor: colors.surface2 }]}>
            <View style={[styles.enclosedBox, { backgroundColor: colors.selection }]}>
              <Txt variant="small">enclosing</Txt>
            </View>
          </View>
        </View>
        <View style={styles.rowWrap}>
          {ICON_SIZES.map(([name, size]) => (
            <View key={name} style={styles.iconItem}>
              <Icon name="calendar" size={size} color={colors.accentText} />
              <Txt variant="small" tone="muted">
                {name}
              </Txt>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACE.m },
  swatchGrid: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.s },
  swatchItem: { width: 84, gap: SPACE.xs },
  swatchBox: { height: 28, borderRadius: RADIUS.chip, borderWidth: StyleSheet.hairlineWidth },
  typeStack: { gap: SPACE.xs },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.m },
  outerCorner: { padding: SPACE.s, borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth },
  innerCorner: {
    paddingVertical: SPACE.xs,
    paddingHorizontal: SPACE.s,
    borderRadius: concentric(RADIUS.card, SPACE.s),
    borderWidth: 1,
  },
  enclosingFrame: {
    padding: SPACE.xs,
    borderRadius: enclosing(RADIUS.control, SPACE.xs),
    borderWidth: StyleSheet.hairlineWidth,
  },
  enclosedBox: { paddingVertical: SPACE.xs, paddingHorizontal: SPACE.s, borderRadius: RADIUS.control },
  iconItem: { alignItems: "center", gap: SPACE.xs, minWidth: 52 },
});
