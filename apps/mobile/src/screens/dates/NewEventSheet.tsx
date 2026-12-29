import { eventStateOf, semesterModules, type IsoDate } from "@studium-autopilot/core";
import { useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { type OwnEventInput, shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import {
  DateRow,
  MenuRow,
  RowGroup,
  Segmented,
  SheetScreen,
  SPACE,
  SwitchRow,
  TextField,
  TimeRow,
  Txt,
  useToast,
} from "../../ui";
import { useNow } from "../model/useNow";
import { DEFAULT_START, defaultEnd, draftOf, editedInput, inputOf, isRanged, newDraft, NO_MODULE } from "./eventDraft";
import { dateParam, startParam } from "./sessionRoute";
import { goBack } from "../../runtime/navigation";
import { useAsyncAction } from "../../runtime/useAsyncAction";

type Category = OwnEventInput["category"];

/**
 * Neuer Termin (and editing an own one with `?id=`; `?datum=&um=` the day and free time it was started from): title, kind,
 * module, day, optional time (one time for a deadline, from/to otherwise), place, note. "Abbrechen" and "Hinzufügen" sit in the
 * bar, so the save action is always visible.
 */
export function NewEventSheet() {
  const { id, datum, um } = useLocalSearchParams<{ id?: string; datum?: string; um?: string }>();
  const { study, timetable } = useSnapshotSelector((s) => ({ study: s.study, timetable: s.timetable }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const existing = id ? study.events.find((e) => e.id === id && e.source === "own") : undefined;
  const noteOf = existing ? eventStateOf(study.eventStates, existing.id)?.note : undefined;
  const [opened] = useState(() =>
    existing ? draftOf(existing, noteOf, today) : newDraft(dateParam(datum) ?? today, startParam(um)),
  );
  const [title, setTitle] = useState(opened.title);
  const [category, setCategory] = useState<Category>(opened.category);
  const [moduleCode, setModuleCode] = useState<string>(opened.moduleCode);
  const [date, setDate] = useState<IsoDate>(opened.date);
  const [from, setFrom] = useState<number | null>(opened.from);
  const [to, setTo] = useState<number | null>(opened.to);
  const [place, setPlace] = useState(opened.place);
  const [note, setNote] = useState(opened.note);
  const modules = useMemo(() => semesterModules(study, today, timetable), [study, timetable, today]);

  const timed = from !== null;
  const ranged = timed && isRanged({ from, category });
  const timeProblem = ranged && to !== null && to <= from ? "Das Ende liegt vor dem Anfang." : null;
  const ready = title.trim().length > 0 && !timeProblem;
  const setTimed = (on: boolean) => {
    setFrom(on ? DEFAULT_START : null);
    setTo(on ? defaultEnd(DEFAULT_START) : null);
  };

  const { busy, run, alive } = useAsyncAction();
  const save = async () => {
    // Once: a second tap before the first answered added the event twice.
    if (!ready || busy) return;
    const typed = { title, category, moduleCode, date, from, to, place, note };
    const done = await run("run", async () => {
      if (!existing) return void (await actions.study.addOwnEvent(inputOf(typed)));
      // The event as it is now: another device may have changed it since the form opened.
      const now = draftOf(existing, noteOf, today);
      await actions.study.updateOwnEvent(existing.id, editedInput(typed, opened, now));
    });
    if (!done.ran || !alive()) return;
    toast({ text: existing ? "Termin geändert." : "Termin angelegt." });
    goBack("/termine");
  };

  return (
    <SheetScreen
      title={existing ? "Termin bearbeiten" : "Neuer Termin"}
      closeLabel="Abbrechen"
      action={{
        label: existing ? "Sichern" : "Hinzufügen",
        onPress: () => void save(),
        disabled: !ready || busy !== null,
      }}
      keyboard
      gap={SPACE.l}
    >
      <TextField
        label="Titel"
        value={title}
        onChangeText={setTitle}
        placeholder="z. B. Abgabe Hausarbeit"
        autoFocus={!existing}
        returnKeyType="next"
      />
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
        <MenuRow
          title="Modul"
          value={moduleCode}
          onChange={setModuleCode}
          options={[{ key: NO_MODULE, label: "ohne" }, ...modules.map((code) => ({ key: code, label: code }))]}
        />
        <DateRow label="Datum" value={date} onChange={setDate} />
        <SwitchRow title="Uhrzeit" value={timed} onChange={setTimed} />
        {timed ? <TimeRow label={ranged ? "Von" : "Um"} minute={from} onChange={setFrom} /> : null}
        {ranged ? <TimeRow label="Bis" minute={to ?? defaultEnd(from ?? DEFAULT_START)} onChange={setTo} /> : null}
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
