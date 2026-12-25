import { memo } from "react";
import { StyleSheet, View } from "react-native";
import { RADIUS, Txt } from "../../../../ui";
import { FIGURE_LINE, figuresOf, labelAt, type Mark, type RingLabel } from "./marks";

const HAIR = 1;

const same = <T extends object>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length &&
  a.every((item, i) => {
    const other = b[i] as T;
    return (Object.keys({ ...item, ...other }) as (keyof T)[]).every((key) => item[key] === other[key]);
  });

/** The marks of a ring, one view each; drawn again only when a mark changes, not with every minute or scroll of the page. */
export const Ring = memo(
  function Ring({ size, marks }: { size: number; marks: readonly Mark[] }) {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {marks.map(({ angle, outer, length, thick, colour, hollow }, i) => (
          <View
            key={i}
            style={[
              {
                position: "absolute",
                left: (size - thick) / 2,
                top: (size - length) / 2,
                width: thick,
                height: length,
                borderRadius: RADIUS.pill,
                transform: [{ rotate: `${angle}deg` }, { translateY: length / 2 - outer }],
              },
              hollow ? { borderWidth: HAIR, borderColor: colour } : { backgroundColor: colour },
            ]}
          />
        ))}
      </View>
    );
  },
  (before, after) => before.size === after.size && same(before.marks, after.marks),
);

/** The figures inside the ring, upright. */
export function RingLabels({
  size,
  labels,
  scale,
  ink,
  quiet,
}: {
  size: number;
  labels: readonly RingLabel[];
  scale: number;
  ink: string;
  quiet: string;
}) {
  const height = FIGURE_LINE * scale;
  return labels.map((label) => {
    const at = labelAt(label, figuresOf(size, scale));
    // A little more than the text's estimate, so that the font never wraps it.
    const width = label.width * 1.1 + 8;
    return (
      <View
        key={`${label.text}${label.angle}`}
        pointerEvents="none"
        style={{
          position: "absolute",
          left: size / 2 + at.x - width / 2,
          top: size / 2 + at.y - height / 2,
          width,
        }}
      >
        <Txt
          variant="small"
          center
          tabular
          weight={label.strong ? "semibold" : "regular"}
          style={{ color: label.colour ?? (label.strong ? ink : quiet) }}
        >
          {label.text}
        </Txt>
      </View>
    );
  });
}
