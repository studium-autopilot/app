import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { joinParts, RIVER, SPACE, Txt, useTheme } from "../../../ui";
import { clothPath } from "../river/art/Marks";
import type { RiverDate } from "../river/riverModel";
import type { Port } from "../river/riverWords";

export interface PortsProps {
  ports: readonly Port[];
  inset: number;
  /** Large text: a row each. */
  stacked: boolean;
  /** An iPad: how far off and what it is share one line. */
  flat: boolean;
  onOpen: (entry: RiverDate) => void;
}

/** The dates the river's flags stand for, each behind its flag: the next ones, or those of the week the student looks at. */
export function Ports({ ports, inset, stacked, flat, onOpen }: PortsProps) {
  return (
    <View style={stacked ? null : styles.row}>
      {ports.map((port, i) => (
        <PortCell
          key={port.key}
          port={port}
          first={i === 0}
          inset={i === 0 || stacked ? inset : flat ? SPACE.l : SPACE.m}
          stacked={stacked}
          flat={flat}
          onOpen={onOpen}
        />
      ))}
    </View>
  );
}

function PortCell({
  port: { entry, kind, when, what, date, near },
  first,
  inset,
  stacked,
  flat,
  onOpen,
}: Omit<PortsProps, "ports"> & { port: Port; first: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const ground = near ? theme.tint(colors.warn, "soft", colors.card) : colors.card;
  // The exact time is the Fristen's to say; what has no date needs its second line.
  const lines = entry && !flat ? [what] : [what, date];
  return (
    <Pressable
      disabled={!entry}
      accessibilityRole={entry ? "button" : undefined}
      accessibilityLabel={entry ? joinParts(when, what, date) : undefined}
      onPress={entry ? () => onOpen(entry) : undefined}
      style={({ pressed }) => [
        styles.port,
        flat ? styles.asWideAsItsWords : stacked ? null : styles.beside,
        { paddingLeft: inset, backgroundColor: pressed ? colors.surface2 : ground, borderColor: colors.border },
        first ? null : stacked ? styles.lineOver : styles.lineBefore,
      ]}
    >
      {kind ? (
        <Svg width={13} height={18} viewBox="-1.4 -1 13 18">
          <Path d="M0 0V16" stroke={colors.muted} strokeWidth={1.4} strokeLinecap="round" />
          <Path d={clothPath(kind, 0.95)} fill={RIVER[kind]} />
        </Svg>
      ) : null}
      <View style={flat ? [styles.asWideAsItsWords, styles.flat] : styles.words}>
        <Txt
          variant="denseTitle"
          tabular
          fit={stacked ? undefined : 0.85}
          style={[styles.when, flat ? styles.whole : null, near ? { color: theme.ink(colors.warn, ground) } : null]}
        >
          {when}
        </Txt>
        {lines.map((line) =>
          line ? (
            <Txt
              key={line}
              variant="meta"
              tone="muted"
              numberOfLines={stacked ? undefined : flat ? 1 : 2}
              style={flat && line === date ? styles.whole : styles.line}
            >
              {line}
            </Txt>
          ) : null,
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "stretch" },
  port: { flexDirection: "row", gap: SPACE.s, paddingVertical: SPACE.s, paddingRight: SPACE.s },
  beside: { flex: 1, minWidth: 0 },
  // A short date leaves its room to the longer one beside it. Spelled out, for the cell and for its words: with `flex` in either,
  // iOS and Android measure the cell as if it held none.
  asWideAsItsWords: { flexGrow: 1, flexShrink: 1, flexBasis: "auto", minWidth: 0 },
  words: { flex: 1, minWidth: 0 },
  flat: { flexDirection: "row", alignItems: "baseline", gap: SPACE.m },
  // One line cuts what is taller: Segoe UI takes 20 pt at this size, a point more than the variant's line.
  when: { lineHeight: 20 },
  // Beside a long title the title gives way, not the date or its time.
  whole: { flexShrink: 0 },
  line: { flexShrink: 1 },
  lineBefore: { borderLeftWidth: StyleSheet.hairlineWidth },
  lineOver: { borderTopWidth: StyleSheet.hairlineWidth },
});
