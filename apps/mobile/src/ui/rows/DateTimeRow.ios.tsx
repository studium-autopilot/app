import { DatePicker, Host } from "@expo/ui/swift-ui";
import { datePickerStyle, environment, labelsHidden, tint } from "@expo/ui/swift-ui/modifiers";
import { isoFromParts, parseIsoDate, type IsoDate } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { Txt } from "../primitives/Text";
import { SPACE, TAP } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/*
 * The native picker speaks `Date`. Only wall-clock parts cross this boundary: a day is built at noon in the device's zone and
 * read back with the same zone, so no instant is ever compared with "today" and DST changes don't shift the day.
 */
function dateOf(day: IsoDate): Date {
  const parts = parseIsoDate(day) ?? { year: 2026, month: 1, day: 1 };
  return new Date(parts.year, parts.month - 1, parts.day, 12);
}

function dateOfMinute(minute: number): Date {
  return new Date(2026, 0, 1, Math.floor(minute / 60), minute % 60);
}

/** A form row with the label on the left and the native compact picker (a tappable date or time chip) on the right. */
function PickerRow({
  label,
  selection,
  time,
  onChange,
}: {
  label: string;
  selection: Date;
  time: boolean;
  onChange: (date: Date) => void;
}) {
  const { colors, scheme } = useTheme();
  const { pad } = useLayout();
  return (
    <View style={[styles.row, { paddingHorizontal: pad }]}>
      <Txt variant="rowTitle" style={styles.label} numberOfLines={1}>
        {label}
      </Txt>
      <Host matchContents colorScheme={scheme} seedColor={colors.accentText} alignment="trailing">
        <DatePicker
          selection={selection}
          displayedComponents={[time ? "hourAndMinute" : "date"]}
          onDateChange={onChange}
          modifiers={[
            datePickerStyle("compact"),
            labelsHidden(),
            environment("locale", "de_DE"),
            tint(colors.accentText),
          ]}
        />
      </Host>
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
      selection={dateOf(value)}
      time={false}
      onChange={(d) => onChange(isoFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate()))}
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
      selection={dateOfMinute(minute)}
      time
      onChange={(d) => onChange(d.getHours() * 60 + d.getMinutes())}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.m, minHeight: TAP, paddingVertical: SPACE.xs },
  label: { flex: 1 },
});
