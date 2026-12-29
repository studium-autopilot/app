import { startValues, type BoardEntry, type BoardField, type BoardLog, type IsoDate } from "@studium-autopilot/core";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useActions } from "../../state/store";
import {
  Button,
  ChoiceChips,
  DateRow,
  shortDate,
  SPACE,
  StepButton,
  TextField,
  Txt,
  useLayout,
  useToast,
} from "../../ui";
import type { BoardColours } from "./useBoardColours";
import { fieldName, typedAmount, typedText } from "./boardText";

type Draft = Readonly<Record<string, string>>;

const draftOf = (values: Readonly<Record<string, number | string>>): Draft =>
  Object.fromEntries(
    Object.entries(values).map(([id, value]) => [id, typeof value === "number" ? typedText(value) : value]),
  );

/**
 * A new entry, for today unless the student picks a day before. It starts from the last one, and picking an option brings that
 * option's last values, so the next set of the same exercise is one tap on "Eintragen".
 */
export function LogForm({
  board,
  log,
  entries,
  today,
  colours,
}: {
  board: string;
  log: BoardLog;
  entries: readonly BoardEntry[];
  today: IsoDate;
  colours: BoardColours;
}) {
  const actions = useActions();
  const toast = useToast();
  const { pad } = useLayout();
  // Null follows today, past midnight too.
  const [day, setDay] = useState<IsoDate | null>(null);
  const [draft, setDraft] = useState<Draft>(() => draftOf(startValues(log, entries)));
  const [busy, setBusy] = useState(false);
  const values = Object.fromEntries(
    log.fields.map((field) => [
      field.id,
      field.kind === "number" ? typedAmount(draft[field.id] ?? "") : draft[field.id],
    ]),
  );
  const complete = log.fields.every((field) => field.kind !== "number" || values[field.id] !== null);
  // Nothing but zeros and empty texts is a form not yet filled.
  const filled = log.fields.some((field) => field.kind !== "choice" && Boolean(values[field.id]));
  const choicesOnly = log.fields.every((field) => field.kind === "choice");
  const save = () => {
    setBusy(true);
    void actions.boards
      .addBoardEntry(board, log.id, values, day ?? undefined)
      .then((entry) => {
        if (!entry) return;
        setDraft((held) => ({
          ...held,
          ...Object.fromEntries(log.fields.filter((field) => field.kind === "text").map((field) => [field.id, ""])),
        }));
        toast({
          text: day ? `Für ${shortDate(day, today)} eingetragen.` : "Eingetragen.",
          action: { label: "Rückgängig", onPress: () => void actions.boards.deleteBoardEntry(board, entry.id) },
        });
      })
      .finally(() => setBusy(false));
  };
  const pick = (field: BoardField, is: string) =>
    setDraft((held) => ({ ...held, ...draftOf(startValues(log, entries, { field: field.id, is })) }));
  return (
    <View style={styles.form}>
      {log.fields.map((field) =>
        field.kind === "choice" ? (
          <ChoiceChips
            key={field.id}
            label={field.label}
            options={(field.options ?? []).map((option) => {
              const own = colours.option(log, field.id, option);
              return { key: option, label: option, ...(own ? { colours: own } : {}) };
            })}
            value={draft[field.id] ?? null}
            onChange={(option) => pick(field, option)}
          />
        ) : field.kind === "number" ? (
          <NumberField
            key={field.id}
            field={field}
            color={colours.page.text}
            text={draft[field.id] ?? ""}
            onChange={(text) => setDraft((held) => ({ ...held, [field.id]: text }))}
          />
        ) : (
          <TextField
            key={field.id}
            label={field.label}
            value={draft[field.id] ?? ""}
            onChangeText={(text) => setDraft((held) => ({ ...held, [field.id]: text }))}
          />
        ),
      )}
      <View style={{ marginHorizontal: -pad }}>
        <DateRow label="Tag" value={day ?? today} onChange={(picked) => setDay(picked < today ? picked : null)} />
      </View>
      <Button
        label="Eintragen"
        variant="main"
        page={colours.page}
        wide
        busy={busy}
        disabled={!complete || !(filled || choicesOnly)}
        onPress={save}
      />
    </View>
  );
}

/** Label and unit at the left, − and + around the number at the right, which can be typed as well. */
function NumberField({
  field,
  color,
  text,
  onChange,
}: {
  field: BoardField;
  color: string;
  text: string;
  onChange: (text: string) => void;
}) {
  const value = typedAmount(text);
  const step = field.step ?? 1;
  const by = (change: number) => onChange(typedText(Math.max(0, (value ?? 0) + change)));
  return (
    <View style={styles.number}>
      <Txt variant="rowTitle" style={styles.name}>
        {fieldName(field.label, field.unit)}
      </Txt>
      <StepButton
        icon="minus"
        label={`${field.label} verringern`}
        disabled={!value}
        color={color}
        onPress={() => by(-step)}
      />
      <View style={styles.input}>
        <TextField
          accessibilityLabel={field.label}
          value={text}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          selectTextOnFocus
          textAlign="center"
        />
      </View>
      <StepButton
        icon="plus"
        label={`${field.label} erhöhen`}
        disabled={false}
        color={color}
        onPress={() => by(step)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: SPACE.m },
  number: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  name: { flex: 1, minWidth: 0 },
  input: { width: 84 },
});
