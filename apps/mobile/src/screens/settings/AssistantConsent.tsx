import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Icon, ICON, LINE_GAP, RowGroup, SETTING_SYMBOL, SettingSymbol, SPACE, TAP, Txt } from "../../ui";
import { useLayout, useTheme } from "../../ui";
import { CONSENT_GROUPS, CONSENT_LEAD, type ConsentRow } from "./consentText";

const ALL = CONSENT_GROUPS.flatMap((group) => group.rows.map((row) => row.title));

/**
 * The consent (`consentText.ts`) as short rows in groups; on the sheets before the button, and read-only from Einstellungen ›
 * KI-Assistenten › "Was dein Assistent darf". A row opens its own part of the full text under it, so a student reads what they
 * asked about and not the whole again; "Ganzen Text zeigen" opens every part at once.
 */
export function AssistantConsent() {
  const { pad } = useLayout();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const all = open.size === ALL.length;
  const toggle = (title: string) =>
    setOpen((now) => new Set(now.has(title) ? [...now].filter((one) => one !== title) : [...now, title]));
  return (
    <>
      <Txt variant="body" style={{ paddingHorizontal: pad }}>
        {CONSENT_LEAD}
      </Txt>
      {CONSENT_GROUPS.map((group) => (
        <RowGroup key={group.label} label={group.label}>
          {group.rows.map((row) => (
            <Disclosure key={row.title} row={row} open={open.has(row.title)} onPress={() => toggle(row.title)} />
          ))}
        </RowGroup>
      ))}
      <Button
        label={all ? "Ganzen Text ausblenden" : "Ganzen Text zeigen"}
        variant="quiet"
        onPress={() => setOpen(new Set(all ? [] : ALL))}
      />
    </>
  );
}

/** A row of the consent, and under it, once open, its full words, starting where the title does. */
function Disclosure({ row, open, onPress }: { row: ConsentRow; open: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  return (
    <View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.row,
          { paddingHorizontal: pad },
          pressed ? { backgroundColor: colors.surface2 } : null,
        ]}
      >
        <SettingSymbol name={row.symbol} tone="muted" />
        <View style={styles.words}>
          <Txt variant="rowTitle">{row.title}</Txt>
          <Txt variant="meta" tone="muted">
            {row.detail}
          </Txt>
        </View>
        <Icon name={open ? "chevron.up" : "chevron.down"} size={ICON.chevron} color={colors.faint} weight="semibold" />
      </Pressable>
      {open ? (
        <View style={[styles.text, { paddingRight: pad, paddingLeft: pad + SETTING_SYMBOL + SPACE.m }]}>
          {row.text.map((paragraph) => (
            <Txt key={paragraph} variant="body" selectable>
              {paragraph}
            </Txt>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.s },
  words: { flex: 1, gap: LINE_GAP },
  text: { gap: SPACE.s, paddingBottom: SPACE.m },
});
