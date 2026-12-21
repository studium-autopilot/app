import { DatePickerDialog, Host, TimePickerDialog, type MaterialColors } from "@expo/ui/jetpack-compose";
import type { IsoDate } from "@studium-autopilot/core";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { fullDate, time, weekdayShort } from "../text/format";
import { pickedDay, pickedMinute, pickerDay, pickerTime } from "./pickerValues";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE, TAP, type Palette } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/** The dialogs in the page's colours, never the wallpaper's: the picked day and the clock's hand in the accent's text tone. */
function dialogColours(colors: Palette): Partial<MaterialColors> {
  // The palette's colours are hex strings; Material's roles say so in their type.
  return {
    primary: colors.accentText,
    onPrimary: colors.card,
    primaryContainer: colors.selection,
    onPrimaryContainer: colors.onSelection,
    surfaceContainerHigh: colors.card,
    surfaceContainerHighest: colors.surface2,
    onSurface: colors.text,
    onSurfaceVariant: colors.muted,
    outline: colors.borderStrong,
    outlineVariant: colors.border,
  } as Partial<MaterialColors>;
}

/**
 * Android's `DateTimeRow`: the label, and the value in the app's words as a tonal chip; a tap opens Material 3's date picker dialog
 * (a calendar, with the pencil to type) or its time picker dialog (24 hours). Abbrechen, back and a tap outside change nothing.
 */
function PickerRow({
  label,
  shown,
  dialog,
}: {
  label: string;
  shown: string;
  dialog: (close: () => void) => ReactNode;
}) {
  const { colors, scheme } = useTheme();
  const { pad } = useLayout();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        style={[styles.row, { paddingHorizontal: pad }]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown}`}
        android_ripple={{ color: colors.border }}
        onPress={() => setOpen(true)}
      >
        <Txt variant="rowTitle" style={styles.label} numberOfLines={1}>
          {label}
        </Txt>
        <View style={[styles.chip, { backgroundColor: colors.accentSoft }]}>
          <Txt tone="accentText" tabular>
            {shown}
          </Txt>
        </View>
      </Pressable>
      {open ? (
        <Host style={styles.dialogHost} colorScheme={scheme} colorOverrides={dialogColours(colors)}>
          {dialog(() => setOpen(false))}
        </Host>
      ) : null}
    </View>
  );
}

export function DateRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: IsoDate;
  onChange: (day: IsoDate) => void;
}) {
  return (
    <PickerRow
      label={label}
      shown={`${weekdayShort(value)} ${fullDate(value)}`}
      dialog={(close) => (
        <DatePickerDialog
          initialDate={pickerDay(value)}
          confirmButtonLabel="OK"
          dismissButtonLabel="Abbrechen"
          onDateSelected={(picked) => {
            close();
            onChange(pickedDay(picked));
          }}
          onDismissRequest={close}
        />
      )}
    />
  );
}

/** Minutes after midnight. */
export function TimeRow({
  label,
  minute,
  onChange,
}: {
  label: string;
  minute: number;
  onChange: (minute: number) => void;
}) {
  return (
    <PickerRow
      label={label}
      shown={time(minute)}
      dialog={(close) => (
        <TimePickerDialog
          initialDate={pickerTime(minute)}
          is24Hour
          confirmButtonLabel="OK"
          dismissButtonLabel="Abbrechen"
          onDateSelected={(picked) => {
            close();
            onChange(pickedMinute(picked));
          }}
          onDismissRequest={close}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.xs },
  label: { flex: 1 },
  // Material's assist chip: 8 dp corners, at least 32 dp high, 12 dp beside the text.
  chip: { borderRadius: RADIUS.control, minHeight: 32, justifyContent: "center", paddingHorizontal: SPACE.m },
  // The dialog draws in a window of its own; its host takes no room in the row.
  dialogHost: { position: "absolute", width: 0, height: 0 },
});
