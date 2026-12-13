import { toBerlin, type IsoDate } from "@studium-autopilot/core";
import type { PageBlock, UnitChange } from "@studium-autopilot/uni";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { ChangeInfo } from "../../state/documents";
import { shortDate } from "../../ui/format";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { Pill } from "../../ui/Pill";
import { Section } from "../../ui/Screen";
import { Txt } from "../../ui/Text";
import { RADIUS, SPACE, TAP } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";
import { Blocks, type WeekRows } from "./CoursePage";
import { DiffText, UnitChanges } from "./DiffText";
import { diffPreview } from "./diffPreview";
import { editSeen, pageLayout, type SectionView } from "./pageLayout";
import { useSeenOnLeave } from "./useSeenOnLeave";

export interface PageSectionsProps {
  blocks: readonly PageBlock[];
  /** An edit of this page the student hasn't seen. */
  change: ChangeInfo | null;
  today: IsoDate;
  /** This week's rows of its tables, tinted. */
  week: WeekRows;
}

/**
 * A page a teacher wrote, by need: a short one in full; a long one as one row per section with its first line, opened in place.
 * An edit stays marked where it is, closed, with its first edited line (new words marked, removed ones struck), until the
 * student expands it (Philip, 11.11.: "bis man ausklappt"); then it shows in full above the section's text and counts as seen.
 */
export function PageSections({ blocks, change, today, week }: PageSectionsProps) {
  const see = useSeenOnLeave();
  const layout = pageLayout(blocks, change?.units ?? []);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(layout.sections.filter((s) => s.open).map((s) => s.index)));
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
  const toggle = (section: SectionView) => {
    const next = new Set(open);
    if (next.has(section.index)) next.delete(section.index);
    else next.add(section.index);
    setOpen(next);
    if (!change || !section.changes.length || !next.has(section.index)) return;
    const seen = new Set(expanded).add(section.index);
    setExpanded(seen);
    if (editSeen(layout, seen)) see([change.id]);
  };
  const date = change ? (
    <View style={styles.changeLine}>
      <Pill label="Text geändert" tone="info" />
      <Txt variant="meta" tone="muted" tabular>
        {shortDate(toBerlin(change.at).date, today)}
      </Txt>
    </View>
  ) : null;
  if (!layout.folded) {
    return (
      <Section>
        {change?.units.length ? <EditRow units={change.units} head={date} onExpand={() => see([change.id])} /> : null}
        <Blocks blocks={blocks} week={week} />
      </Section>
    );
  }
  return (
    <Section gap={SPACE.s}>
      {date}
      {layout.sections.map((section) => (
        <View key={section.index} style={styles.section}>
          <SectionRow section={section} open={open.has(section.index)} onPress={() => toggle(section)} />
          {open.has(section.index) ? (
            <Section gap={SPACE.m}>
              {section.changes.length ? <ChangeBox units={section.changes} /> : null}
              <Blocks blocks={section.body} week={week} />
            </Section>
          ) : null}
        </View>
      ))}
    </Section>
  );
}

/**
 * A section's row: its title over its first line while closed, or over the first line of an edit waiting there, and the
 * disclosure.
 */
function SectionRow({ section, open, onPress }: { section: SectionView; open: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const edit = section.changes[0];
  const title = section.title ?? (edit ? "Text" : section.preview);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.row, { borderTopColor: colors.border }, pressed ? { backgroundColor: colors.surface2 } : null]}
    >
      <View style={styles.flex}>
        <View style={styles.titleLine}>
          {/* An untitled section's row is its first line: one line while closed, as the open text follows right under it. */}
          <Txt variant="rowTitle" numberOfLines={section.title === null && !open ? 1 : undefined} style={styles.title}>
            {title}
          </Txt>
          {section.changes.length ? <Pill label="Text geändert" tone="info" /> : null}
        </View>
        {!open && edit ? <DiffText parts={diffPreview(edit.parts)} variant="meta" /> : null}
        {!open && !edit && section.title !== null && section.preview ? (
          <Txt variant="meta" tone="muted" numberOfLines={1}>
            {section.preview}
          </Txt>
        ) : null}
      </View>
      <Icon name={open ? "chevron.up" : "chevron.down"} size={ICON.chevron} color={colors.faint} weight="semibold" />
    </Pressable>
  );
}

/** An edit on a page read in full: closed, its first edited line under `head`; expanded, every edited line. */
function EditRow({ units, head, onExpand }: { units: readonly UnitChange[]; head: ReactNode; onExpand: () => void }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const first = units[0];
  return (
    <View style={styles.section}>
      <Pressable
        onPress={() => {
          if (!open) onExpand();
          setOpen(!open);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.row, { borderTopColor: colors.border }, pressed ? { backgroundColor: colors.surface2 } : null]}
      >
        <View style={styles.flex}>
          {head}
          {!open && first ? <DiffText parts={diffPreview(first.parts)} variant="meta" /> : null}
        </View>
        <Icon name={open ? "chevron.up" : "chevron.down"} size={ICON.chevron} color={colors.faint} weight="semibold" />
      </Pressable>
      {open ? <ChangeBox units={units} /> : null}
    </View>
  );
}

/** The edits of a section on the card colour with an `info` edge, so the tint on the new words stands out. */
function ChangeBox({ units }: { units: readonly UnitChange[] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: colors.card, borderColor: colors.frame, borderLeftColor: colors.info }]}>
      <UnitChanges units={units} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: SPACE.xs },
  changeLine: { flexDirection: "row", alignItems: "center", gap: SPACE.s, flexWrap: "wrap" },
  section: { gap: SPACE.s },
  row: {
    flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth,
  },
  titleLine: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: SPACE.s, rowGap: SPACE.xs },
  title: { flexShrink: 1 },
  box: { borderRadius: RADIUS.control, borderWidth: StyleSheet.hairlineWidth, borderLeftWidth: 3, padding: SPACE.m },
});
