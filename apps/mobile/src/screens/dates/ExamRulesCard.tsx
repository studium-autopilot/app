import type { ExamProcedure } from "@studium-autopilot/core";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../../ui/Icon";
import { ICON } from "../../ui/iconSize";
import { Txt } from "../../ui/Text";
import { RADIUS, SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { RuleList } from "../model/RuleList";
import { tie } from "../model/rules";
import { examRuleGroups } from "./examRules";
import { joinParts } from "../../ui/format";

/**
 * Prüfungen's last card, folded as in Obsidian: "Regeln", what it holds and the general part; open, a group each for
 * withdrawal, retakes, passing, inspection and Nachteilsausgleich with their paragraphs and pages (`RuleList`). In a degree whose
 * parts follow different general parts, one card each, led by the names of its parts (`parts`; empty where there is one card).
 */
export function ExamRulesCard({ procedure, parts }: { procedure: ExamProcedure; parts: readonly string[] }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => examRuleGroups(procedure), [procedure]);
  const contents = groups.map((g) => g.title).join(", ");
  const named = parts.join(", ");
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.frame }]}>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${named ? `Regeln für ${named}, ` : "Regeln "}der ${procedure.name}: ${contents}`}
        style={({ pressed }) => [styles.head, { padding: pad }, pressed ? { backgroundColor: colors.surface2 } : null]}
      >
        <View style={styles.flex}>
          <Txt variant="caps" tone="muted">
            Regeln
          </Txt>
          {named ? (
            <Txt variant="rowTitle" tone="text">
              {named}
            </Txt>
          ) : null}
          <Txt variant="meta" tone={named ? "muted" : "text"}>
            {joinParts(contents, tie(procedure.name))}
          </Txt>
        </View>
        <Icon name={open ? "chevron.up" : "chevron.down"} size={ICON.chevron} color={colors.faint} weight="semibold" />
      </Pressable>
      {open ? (
        <View style={[styles.body, { borderTopColor: colors.border }]}>
          <RuleList groups={groups} inset={pad} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  flex: { flex: 1 },
  body: { borderTopWidth: StyleSheet.hairlineWidth },
});
