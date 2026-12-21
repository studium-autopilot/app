import type { DiffRun, UnitChange } from "@studium-autopilot/uni";
import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { joinParts, partRuns, SPACE, type TextVariant, Txt, useTheme } from "../../ui";

/** The " · " `partRuns` sets between runs, no break before the "·": a table row's cells here are runs of their own. */
const CELL_SEPARATOR = (partRuns(["-", "-"])[1] ?? "").slice(0, -1);

/** VoiceOver reads neither bold nor a strike: it hears "neu: 21, entfernt: 9" around the words. */
export function diffSpeech(parts: readonly (readonly DiffRun[])[]): string {
  return joinParts(
    ...parts.map((runs) =>
      runs
        .map((run) =>
          run.mark === "added" ? `neu: ${run.text},` : run.mark === "removed" ? `entfernt: ${run.text},` : run.text,
        )
        .join(" "),
    ),
  );
}

/**
 * What changed in a text, read as it is now: new words in the text's weight on the soft tint of `info` (new is `info`
 * everywhere), removed ones struck through in `muted` where they stood. A table row's cells are joined with " · ". Never cut: a
 * closed row passes `diffPreview`'s sentences. Bold on the chip's tint, a changed sentence was the loudest thing on a module's
 * page, and in dark as bright as its next date's card (review o4).
 */
export function DiffText({
  parts,
  variant = "body",
}: {
  parts: readonly (readonly DiffRun[])[];
  variant?: TextVariant;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const added = { backgroundColor: theme.tint(colors.info, "soft", colors.card) };
  const shown = parts.filter((runs) => runs.length > 0);
  return (
    <View accessible accessibilityLabel={diffSpeech(parts)}>
      <Txt variant={variant}>
        {shown.map((runs, part) => (
          <Fragment key={part}>
            {part > 0 ? CELL_SEPARATOR : null}
            {runs.map((run, index) => (
              <Fragment key={index}>
                {index > 0 ? " " : null}
                {run.mark === "same" ? (
                  run.text
                ) : (
                  <Txt
                    variant={variant}
                    tone={run.mark === "removed" ? "muted" : "text"}
                    strike={run.mark === "removed"}
                    style={run.mark === "added" ? added : null}
                  >
                    {run.text}
                  </Txt>
                )}
              </Fragment>
            ))}
          </Fragment>
        ))}
      </Txt>
    </View>
  );
}

/** The edited units of a page, one per line: a row of a table, a paragraph, a list item, each as `DiffText`. */
export function UnitChanges({ units, variant }: { units: readonly UnitChange[]; variant?: TextVariant }) {
  return (
    <View style={styles.units}>
      {units.map((unit, index) => (
        <View key={index} style={styles.unit}>
          {unit.kind === "item" ? <Txt tone="muted">•</Txt> : null}
          <View style={styles.flex}>
            <DiffText parts={unit.parts} variant={variant} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  units: { gap: SPACE.xs },
  unit: { flexDirection: "row", gap: SPACE.s },
  flex: { flex: 1 },
});
