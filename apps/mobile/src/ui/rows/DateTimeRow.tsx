import { formatClock, type IsoDate } from "@studium-autopilot/core";
import { useEffect, useRef, type ChangeEvent } from "react";
import { StyleSheet, View } from "react-native";
import { fieldDay, fieldMinute } from "./dateFieldValue";
import { Txt } from "../primitives/Text";
import { RADIUS, SPACE, TAP, TYPE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/**
 * The web export's `DateTimeRow` (the Windows app and the web harness): the label and the browser's own date or time field in
 * the app's field look, where SwiftUI has its compact picker. A click on its digits puts the cursor there for typing (digit by
 * digit, the arrow keys step them); its icon or Alt+Down opens the browser's calendar or time list, which, open, takes every key,
 * so a click on the digits never opens it. The field is the browser's, not React's: while the student types a day it holds no
 * value, and a controlled field would put the old one back after every key, so it takes the row's value only while it isn't
 * focused and gives a whole value to `onChange`; one left half typed shows the row's value again.
 */
const SYSTEM_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function FieldRow({
  label,
  type,
  value,
  read,
}: {
  label: string;
  type: "date" | "time";
  value: string;
  read: (value: string) => boolean;
}) {
  const { colors, scheme } = useTheme();
  const { pad } = useLayout();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = field.current;
    if (input && input !== globalThis.document?.activeElement && input.value !== value) input.value = value;
  }, [value]);
  const style = {
    // react-native-web's System font, which every text of the app draws in (a field otherwise takes the browser's own).
    fontFamily: SYSTEM_FONT,
    fontSize: TYPE.body,
    fontVariantNumeric: "tabular-nums",
    color: colors.accentText,
    backgroundColor: colors.card,
    border: `1px solid ${colors.borderStrong}`,
    borderRadius: RADIUS.control,
    padding: `${SPACE.xs + 2}px ${SPACE.s}px`,
    minHeight: TAP - 8,
    colorScheme: scheme,
    cursor: "pointer",
  } as const;
  return (
    <View style={[styles.row, { paddingHorizontal: pad }]}>
      <Txt variant="rowTitle" style={styles.label} numberOfLines={1}>
        {label}
      </Txt>
      <input
        ref={field}
        type={type}
        aria-label={label}
        defaultValue={value}
        required
        style={style}
        onChange={(event: ChangeEvent<HTMLInputElement>) => void read(event.target.value)}
        onBlur={(event) => {
          if (!read(event.target.value)) event.target.value = value;
        }}
      />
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
    <FieldRow
      label={label}
      type="date"
      value={value}
      read={(text) => {
        const day = fieldDay(text);
        if (day && day !== value) onChange(day);
        return day !== null;
      }}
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
    <FieldRow
      label={label}
      type="time"
      value={formatClock(minute)}
      read={(text) => {
        const typed = fieldMinute(text);
        if (typed !== null && typed !== minute) onChange(typed);
        return typed !== null;
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.xs },
  label: { flex: 1 },
});
