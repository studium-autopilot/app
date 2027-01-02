import {
  degreeOf,
  familyOf,
  nextSemester,
  poChoices,
  programmeFamilies,
  PROGRAMMES,
  programmeOf,
  semesterOfDate,
  studySemesterNumber,
  type Degree,
  type IsoDate,
  type Programme,
  type ProgrammeFamily,
  type ProgrammeId,
  type SemesterName,
} from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { Fragment, useState } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Button, RADIUS, Row, RowGroup, SearchField, Segmented, SelectionRing, SPACE, Txt, useTheme } from "../../ui";
import { useNow } from "../model/useNow";

import {
  olderPoNote,
  poLabel,
  poMeta,
  programmeGroups,
  renamedLine,
  rowNames,
  studyStartChoices,
  type PickerRow,
} from "../settings/profileChoices";
import { programmeHits } from "../settings/programmeHits";
import { noProgrammeInAppText, PROGRAMME_SEARCH_PLACEHOLDER } from "../settings/programmeText";

import { MissingProgramme, type MissingChoice } from "./MissingProgramme";
import { studyYears } from "./onboardingSteps";

/**
 * The programme, stored at once (the catalog and with it the Varianten follow it). The degrees are views of one list; a tab
 * with programmes of several faculties groups them under the faculty. Each programme stands once: the caller picks its PO by the
 * study start (`defaultPo`), and the PO step asks only where two fit. Under the list "Mein Studiengang fehlt" (`MissingProgramme`),
 * where the student picks their programme from the university's list: one the app doesn't have picks the app's restricted mode,
 * one it has picks its family, as a row of the list would. A row leaves out the degree every
 * programme of its tab starts with ("M.Sc." under Master: `rowNames`), so fewer names wrap. A renamed programme has a row under
 * each name, the former one saying what it is called now (`renamedLine`); both rows are the one programme, so both carry its
 * mark, and the study start decides the PO as for any other. Above it all a search field: while something is typed, the
 * programmes of every degree it finds (`programmeHits`) stand in for the tabs and their list, and "Mein Studiengang fehlt" stays
 * under them. Also the Studiengang sheet of Einstellungen.
 */

export function ProgrammeStep({
  onPicked,
  missing,
  unanswered = false,
}: {
  onPicked: (family: ProgrammeFamily) => void;
  missing: MissingChoice;
  /** The first start before a pick: no programme carries the mark, though a profile without one counts as EcoBA (`programmeOf`). */
  unanswered?: boolean;
}) {
  const study = useSnapshotSelector((s) => s.study);
  const families = programmeFamilies();
  // While "Mein Studiengang fehlt" is picked no programme of the list is.
  const current =
    missing.picked || unanswered ? null : (familyOf(programmeOf(study.profile), families)?.family ?? null);
  const groups = programmeGroups(families);
  const [degree, setDegree] = useState<Degree>(
    families.find((f) => f.family === current)?.degree ?? groups[0]?.degree ?? "bachelor",
  );
  const shown = groups.find((g) => g.degree === degree) ?? groups[0];
  const sections = shown?.sections ?? [];
  const names = rowNames(sections.flatMap((section) => section.rows.map((one) => one.name)));
  const [query, setQuery] = useState("");
  const hits = programmeHits(query);
  // Its tab too, so the pick shows once the search is empty again.
  const pick = (family: ProgrammeFamily) => {
    Keyboard.dismiss();
    setDegree(family.degree);
    onPicked(family);
  };
  const programmeRow = (one: PickerRow, title: string) => {
    const renamed = renamedLine(one);
    return (
      <Row
        key={`${one.family.family} ${one.name}`}
        title={title}
        {...(renamed ? { meta: renamed } : {})}
        end={{ kind: "pick", picked: current === one.family.family }}
        onPress={() => pick(one.family)}
      />
    );
  };
  let row = 0;
  return (
    <View style={styles.stack}>
      <SearchField value={query} onChange={setQuery} placeholder={PROGRAMME_SEARCH_PLACEHOLDER} />
      {hits ? null : (
        <Segmented<Degree>
          options={groups.map((g) => ({ key: g.degree, label: g.label }))}
          value={degree}
          onChange={setDegree}
        />
      )}
      {hits
        ? null
        : sections.map((section) => (
            <RowGroup key={section.faculty} {...(section.label ? { label: section.label } : {})}>
              {section.rows.map((one) => programmeRow(one, names[row++] ?? one.name))}
            </RowGroup>
          ))}
      {/* With "Mein Studiengang fehlt" picked, its own list has these among the university's, so no programme stands twice. */}
      {hits?.length && !missing.picked ? <RowGroup>{hits.map((one) => programmeRow(one, one.name))}</RowGroup> : null}
      {hits?.length === 0 && !missing.picked ? (
        <Txt variant="meta" tone="muted">
          {noProgrammeInAppText(query)}
        </Txt>
      ) : null}
      <MissingProgramme
        choice={missing}
        {...(hits ? { query } : {})}
        onInApp={(programme) => {
          // A programme the app has, found in the university's list: its family, as a pick from the list above.
          const family = familyOf(programme, families);
          if (family) pick(family);
        }}
      />
    </View>
  );
}

/** One part's Prüfungsordnung choice in `PoStep`. */
export interface PoPick {
  /** Heading for the row group when picking a part's PO alongside another or on its own. */
  label?: string;
  family: ProgrammeFamily;
  choices: readonly Programme[];
  value: ProgrammeId;
  onChange: (po: ProgrammeId) => void;
}

/** Builds the PO choice groups for `PoStep` across Part 0 and the partner part (wherever `poChoices` leaves >1 PO). */
export function buildPoPicks(input: {
  programmeId: ProgrammeId;
  partnerId: ProgrammeId | undefined;
  other: boolean;
  studyStart: SemesterName;
  today: IsoDate;
  onHead: (po: ProgrammeId) => void;
  onPartner: (po: ProgrammeId) => void;
}): PoPick[] {
  const family = input.other ? undefined : familyOf(input.programmeId);
  const partnerFamily = input.partnerId ? familyOf(input.partnerId) : undefined;
  const pos = family ? poChoices(family, input.studyStart, input.today) : [];
  const partnerPos = partnerFamily ? poChoices(partnerFamily, input.studyStart, input.today) : [];
  const partName = (id: ProgrammeId, fallback: string) => PROGRAMMES.find((p) => p.id === id)?.part?.name ?? fallback;
  return [
    ...(family && pos.length > 1
      ? [
          {
            ...(partnerPos.length > 1 ? { label: partName(input.programmeId, family.name) } : {}),
            family,
            choices: pos,
            value: input.programmeId,
            onChange: input.onHead,
          },
        ]
      : []),
    ...(partnerFamily && input.partnerId && partnerPos.length > 1
      ? [
          {
            label: partName(input.partnerId, partnerFamily.name),
            family: partnerFamily,
            choices: partnerPos,
            value: input.partnerId,
            onChange: input.onPartner,
          },
        ]
      : []),
  ];
}

/**
 * The Prüfungsordnung, where the study start leaves two or more (`poChoices`) for the main programme or the partner part: each
 * part's start default preselected alongside the newer ones an earlier student may have switched to. Under each what decides it,
 * so the default doesn't read as a guess. A renamed programme's POs carry the name of each (`poLabel`).
 */
export function PoStep({ picks, start }: { picks: readonly PoPick[]; start: SemesterName }) {
  return (
    <View style={styles.stack}>
      {picks.map((pick) => {
        const own = pick.choices[pick.choices.length - 1];
        return (
          <View key={pick.family.family} style={styles.stack}>
            <RowGroup {...(pick.label ? { label: pick.label } : {})}>
              {pick.choices.map((programme) => {
                const meta = poMeta(programme.po);
                return (
                  <Row
                    key={programme.id}
                    title={poLabel(pick.family, programme)}
                    {...(meta ? { meta } : {})}
                    end={{ kind: "pick", picked: pick.value === programme.id }}
                    onPress={() => pick.onChange(programme.id)}
                  />
                );
              })}
            </RowGroup>
            {own ? (
              <Txt variant="meta" tone="muted">
                {olderPoNote(pick.value, start) ??
                  `Mit Studienbeginn ${start} studierst du nach der ${poLabel(pick.family, own)}, außer du bist in eine neuere gewechselt.`}
              </Txt>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/**
 * The study starts as a table of study years (`studyYears`): winter semesters on the left, the summer semester after each on
 * the right, newest first, so a student finds the year they began in before the term; "Frühere Jahre" opens six more years at a
 * time. Under it the Fachsemester the choice makes of today, so the pick says what it does. For a start older than every PO the
 * app has of the programme (or of a part of the degree) the year says so right under it, where a long list can't hide it. Also
 * the Studienbeginn sheet of Einstellungen, where the Urlaubssemester (`leave`) count.
 */
export function StartStep({
  value,
  leave = [],
  onChange,
}: {
  value: SemesterName | null;
  leave?: readonly SemesterName[];
  onChange: (start: SemesterName) => void;
}) {
  const { today } = useNow();
  const study = useSnapshotSelector((s) => s.study);
  const [opened, setOpened] = useState<SemesterName | null>(null);
  const choices = studyStartChoices(
    today,
    [value, opened].filter((name) => name !== null),
  );
  const earlier = nextSemester(choices.at(-1) ?? semesterOfDate(today), -1);
  const now = semesterOfDate(today);
  const number = studySemesterNumber({ ...study.profile, studyStart: value, leaveSemesters: leave }, today, now);
  const parts = degreeOf(study.profile)?.parts ?? [programmeOf(study.profile)];
  const notes = value ? parts.map((id) => olderPoNote(id, value)).filter((note) => note !== null) : [];
  return (
    <View style={styles.stack}>
      <View style={styles.table} accessibilityRole="radiogroup">
        {studyYears(choices).map((year) => (
          <Fragment key={year.winter ?? year.summer}>
            <View style={styles.year}>
              <SemesterCell name={year.winter} chosen={value} onChange={onChange} />
              <SemesterCell name={year.summer} chosen={value} onChange={onChange} />
            </View>
            {value !== null && (year.winter === value || year.summer === value)
              ? notes.map((note) => (
                  <Txt key={note} variant="meta" tone="muted">
                    {note}
                  </Txt>
                ))
              : null}
          </Fragment>
        ))}
      </View>
      <Button label="Frühere Jahre" onPress={() => setOpened(earlier)} />
      {value ? (
        <Txt variant="meta" tone="muted">
          {number ? `Jetzt im ${number}. Fachsemester` : `1. Fachsemester ab ${value}`}
        </Txt>
      ) : null}
    </View>
  );
}

/** A cell of the study start table: the chosen one on the `selection` tone, as a chosen chip; an empty cell keeps its place. */
function SemesterCell({
  name,
  chosen,
  onChange,
}: {
  name: SemesterName | null;
  chosen: SemesterName | null;
  onChange: (start: SemesterName) => void;
}) {
  const { colors } = useTheme();
  // An empty cell takes a cell's frame and padding unseen: flex shares out the room after them, so a lone cell would grow wider.
  if (!name) return <View style={[styles.cellSlot, styles.cell, styles.emptyCell]} />;
  const selected = name === chosen;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={() => {
        void Haptics.selectionAsync();
        onChange(name);
      }}
      style={({ pressed }) => [
        styles.cellSlot,
        styles.cell,
        {
          borderColor: selected ? colors.selection : colors.borderStrong,
          backgroundColor: selected ? colors.selection : pressed ? colors.surface2 : colors.card,
        },
      ]}
    >
      <Txt variant="title500" tone={selected ? "onSelection" : "text"} tabular center>
        {name}
      </Txt>
      {selected ? <SelectionRing radius={RADIUS.control} over={CELL_FRAME} /> : null}
    </Pressable>
  );
}

/** A cell's frame: the unchosen one's line, which a chosen one's ring covers. */
const CELL_FRAME = 1;

/**
 * The Varianten of the programme and "noch offen" as rows with a check on the chosen one, the pick list of Studiengang and
 * Unterlagen (the step is left out where there is one Variante).
 */
const styles = StyleSheet.create({
  stack: { gap: SPACE.l },
  pair: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.l },
  half: { flex: 1 },
  table: { gap: SPACE.s },
  year: { flexDirection: "row", gap: SPACE.s },
  // Taller than a form's chip: these are the step's whole answer, at a tap target's height and more.
  cellSlot: { flex: 1, minHeight: 48 },
  cell: {
    borderWidth: CELL_FRAME,
    borderRadius: RADIUS.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACE.s,
  },
  emptyCell: { borderColor: "transparent" },
});
