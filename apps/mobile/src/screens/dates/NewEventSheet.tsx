import { eventStateOf, semesterModules, type IsoDate } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { useActions, useSnapshot, type OwnEventInput } from "../../state/store";
import { DateRow, TimeRow } from "../../ui/DateTimeRow";
import { MenuRow } from "../../ui/MenuRow";
import { RowGroup } from "../../ui/RowGroup";
import { SheetScreen } from "../../ui/SheetScreen";
import { Segmented } from "../../ui/Segmented";
import { SwitchRow } from "../../ui/SwitchRow";
import { Txt } from "../../ui/Text";
import { TextField } from "../../ui/TextField";
import { SPACE } from "../../ui/theme";
import { useToast } from "../../ui/Toast";
import { useNow } from "../model/useNow";
import { goBack } from "../../ui/navigation";
import { useAsyncAction } from "../../ui/useAsyncAction";

type Category = OwnEventInput["category"];
const NO_MODULE = "–";

/** First suggestion when the student switches the time on. */
const DEFAULT_START = 10 * 60;
const DEFAULT_LENGTH = 90;

/**
 * Neuer Termin (and editing an own one with `?id=`): title, kind, module, day, optional time (one time for a deadline, from/to
 * otherwise), place, note. "Abbrechen" and "Hinzufügen" sit in the bar, so the save action is always visible.
 */
export function NewEventSheet() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { study, timetable } = useSnapshot();
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const existing = id ? study.events.find((e) => e.id === id && e.source === "own") : undefined;
  const [title, setTitle] = useState(existing?.title ?? "");
  const [category, setCategory] = useState<Category>(existing && existing.category !== "deadline" && existing.category !== "exam" ? "event" : (existing?.category as Category | undefined) ?? "deadline");
  const [moduleCode, setModuleCode] = useState<string>(existing?.moduleCode ?? NO_MODULE);
  const [date, setDate] = useState<IsoDate>(existing?.start ?? today);
  const [from, setFrom] = useState<number | null>(existing?.startMinute ?? null);
  const [to, setTo] = useState<number | null>(existing?.endMinute ?? (existing?.startMinute !== undefined ? existing.startMinute + DEFAULT_LENGTH : null));
  const [place, setPlace] = useState(existing?.place ?? "");
  const [note, setNote] = useState(existing ? (eventStateOf(study.eventStates, existing.id)?.note ?? "") : "");
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);

  const timed = from !== null;
  const ranged = timed && category !== "deadline";
  const timeProblem = ranged && to !== null && to <= from ? "Das Ende liegt vor dem Anfang." : null;
  const ready = title.trim().length > 0 && !timeProblem;
  const setTimed = (on: boolean) => {
    setFrom(on ? DEFAULT_START : null);
    setTo(on ? DEFAULT_START + DEFAULT_LENGTH : null);
  };

  const { busy, run, alive } = useAsyncAction();
  const save = async () => {
    // Once: a second tap before the first answered added the event twice.
    if (!ready || busy) return;
    const input: OwnEventInput = {
      title: title.trim(),
      category,
      start: date,
      ...(moduleCode !== NO_MODULE ? { moduleCode } : {}),
      ...(from !== null ? { startMinute: from } : {}),
      ...(ranged && to !== null ? { endMinute: to } : {}),
      ...(place.trim() ? { place: place.trim() } : {}),
      note: note.trim(),
    };
    const done = await run("run", async () => {
      if (existing) await actions.updateOwnEvent(existing.id, input);
      else await actions.addOwnEvent(input);
    });
    if (!done.ran || !alive()) return;
    toast({ text: existing ? "Termin geändert." : "Termin angelegt." });
    goBack("/termine");
  };

  return (
    <SheetScreen
      title={existing ? "Termin bearbeiten" : "Neuer Termin"}
      closeLabel="Abbrechen"
      action={{ label: existing ? "Sichern" : "Hinzufügen", onPress: () => void save(), disabled: !ready || busy !== null }}
      keyboard
      gap={SPACE.l}
    >
      <TextField label="Titel" value={title} onChangeText={setTitle} placeholder="z. B. Abgabe Hausarbeit" autoFocus={!existing} returnKeyType="next" />
      <Segmented<Category>
        value={category}
        onChange={setCategory}
        options={[
          { key: "deadline", label: "Frist" },
          { key: "event", label: "Termin" },
          { key: "exam", label: "Prüfung" },
        ]}
      />
      <RowGroup>
        <MenuRow title="Modul" value={moduleCode} onChange={setModuleCode} options={[{ key: NO_MODULE, label: "ohne" }, ...modules.map((code) => ({ key: code, label: code }))]} />
        <DateRow label="Datum" value={date} onChange={setDate} />
        <SwitchRow title="Uhrzeit" value={timed} onChange={setTimed} />
        {timed ? <TimeRow label={ranged ? "Von" : "Um"} minute={from} onChange={setFrom} /> : null}
        {ranged ? <TimeRow label="Bis" minute={to ?? from + DEFAULT_LENGTH} onChange={setTo} /> : null}
      </RowGroup>
      {timeProblem ? (
        <Txt variant="meta" tone="warn">
          {timeProblem}
        </Txt>
      ) : null}
      <TextField label="Ort" value={place} onChangeText={setPlace} placeholder="optional" />
      <TextField label="Notiz" value={note} onChangeText={setNote} multiline lines={3} placeholder="optional" />
    </SheetScreen>
  );
}
