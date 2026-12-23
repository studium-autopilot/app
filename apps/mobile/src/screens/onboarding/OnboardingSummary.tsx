import {
  familyOf,
  headedDegree,
  isOtherProgramme,
  partSlot,
  PROGRAMMES,
  programmeOf,
  type SemesterName,
  type TrackChoice,
} from "@studium-autopilot/core";
import type { SFSymbol } from "expo-symbols";
import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector, type useSnapshot } from "../../state/store";
import { deviceWord } from "../settings/deviceWord";
import { count, joinParts, RowGroup, SettingRow, trackLabel, typedGrade, useLayout, useTheme } from "../../ui";
import { PART_MISSING, PART_SLOT_LABEL, partInSlot } from "../settings/profileChoices";
import { OTHER_PROGRAMME_LABEL } from "../settings/programmeText";
import { storageChoices, type StorageRoot } from "../settings/storageText";
import type { OnboardingStep } from "./onboardingSteps";

/** The answers of the first start so far, as the screen holds them until the start completes. */
export interface OnboardingDraft {
  studyStart: SemesterName;
  track: TrackChoice;
  firstName: string;
  /** The Zielnote once the field holds a valid target on the degree's scale, else null. */
  targetGrade: number | null;
  storage: StorageRoot;
  /** Android: the picked folder as the Files app names it (`folderPath`), "" before a pick; undefined elsewhere. */
  folder?: string;
  /** "Mein Studiengang fehlt": the name typed so far. */
  missingName: string;
}

interface Entry {
  key: string;
  step: OnboardingStep;
  symbol: SFSymbol;
  title: string;
  state?: string;
  detail?: string;
}

/** The selected row's mark, as a picked row has it (`Row selected`): the tint alone reads as a pressed row. */
const EDGE = 3;

/**
 * "Deine Angaben" during the first start: what the student has answered so far, row by row as Einstellungen' Deine Angaben shows
 * the same things (symbol, name, the answer on its line, the Studiengang's name under it), so the answers look the same here as
 * later. A tap on a row goes back to its step. The rows grow with the steps (`summarySteps`); the Vorname and the Zielnote appear
 * once given, both being optional. Beside the step (`current`, a wide iPad) the step on screen is marked as a picked row is, and
 * its row shows the choice live.
 */
export function OnboardingSummary({
  steps,
  current,
  draft,
  onOpen,
}: {
  steps: readonly OnboardingStep[];
  current: OnboardingStep | null;
  draft: OnboardingDraft;
  onOpen: (step: OnboardingStep) => void;
}) {
  const { colors } = useTheme();
  const { pad } = useLayout();
  const { study, interests } = useSnapshotSelector((s) => ({ study: s.study, interests: s.interests }), shallowEqual);
  const groups = steps
    .map((step) => ({ step, entries: entriesOf(step, step === current, draft, study, interests.followedGroups.size) }))
    .filter(({ entries }) => entries.length > 0);
  if (!groups.length) return null;
  const row = (entry: Entry, here: boolean) => (
    <SettingRow
      key={entry.key}
      symbol={entry.symbol}
      title={entry.title}
      {...(entry.state ? { state: entry.state } : {})}
      {...(entry.detail ? { detail: entry.detail } : {})}
      active={Boolean(entry.state ?? entry.detail)}
      // The step on screen opens nothing; it keeps the chevron's room, so its answer stays put once it gets one.
      {...(here ? { chevron: "room" as const } : { onPress: () => onOpen(entry.step) })}
    />
  );
  return (
    <RowGroup label="Deine Angaben">
      {groups.flatMap(({ step, entries }) =>
        step === current
          ? [
              // The step on screen, all its rows under one tint and one edge.
              <View key={step} style={{ backgroundColor: colors.accentSoft }}>
                {entries.map((entry, i) => (
                  <Fragment key={entry.key}>
                    {i > 0 ? (
                      <View style={[styles.hairline, { backgroundColor: colors.border, marginLeft: pad }]} />
                    ) : null}
                    {row(entry, true)}
                  </Fragment>
                ))}
                <View style={[styles.edge, { backgroundColor: colors.accentText }]} />
              </View>,
            ]
          : entries.map((entry) => row(entry, false)),
      )}
    </RowGroup>
  );
}

function entriesOf(
  step: OnboardingStep,
  here: boolean,
  draft: OnboardingDraft,
  study: ReturnType<typeof useSnapshot>["study"],
  followed: number,
): Entry[] {
  switch (step) {
    case "programme": {
      // Nothing before the pick: a profile without a programme would read as EcoBA (`programmeOf`).
      if (study.profile.programme === undefined)
        return [{ key: step, step, symbol: "graduationcap", title: "Studiengang" }];
      const name = isOtherProgramme(study.profile)
        ? draft.missingName.trim() || OTHER_PROGRAMME_LABEL
        : PROGRAMMES.find((p) => p.id === programmeOf(study.profile))?.name;
      return [{ key: step, step, symbol: "graduationcap", title: "Studiengang", ...(name ? { detail: name } : {}) }];
    }
    case "part": {
      // The degree's second part by its short name, or that the app has none for it yet.
      const degree = isOtherProgramme(study.profile) ? null : headedDegree(study.profile);
      const slot = degree && partSlot(degree.frame);
      if (!degree || !slot) return [];
      const id = partInSlot(degree);
      const name = id === undefined ? PART_MISSING : PROGRAMMES.find((p) => p.id === id)?.part?.name;
      return [
        {
          key: step,
          step,
          symbol: "book.closed",
          title: PART_SLOT_LABEL[slot.role],
          ...(name ? { detail: name } : {}),
        },
      ];
    }
    case "start":
      return [{ key: step, step, symbol: "calendar", title: "Studienbeginn", state: draft.studyStart }];
    case "po": {
      const degree = isOtherProgramme(study.profile) ? null : headedDegree(study.profile);
      const headId = programmeOf(study.profile);
      const partnerId = degree ? partInSlot(degree) : undefined;
      const headPo = PROGRAMMES.find((p) => p.id === headId)?.po.name;
      const partnerPo = partnerId ? PROGRAMMES.find((p) => p.id === partnerId)?.po.name : undefined;
      const headChoices = (familyOf(headId)?.pos.length ?? 0) > 1;
      const partnerChoices = partnerId !== undefined && (familyOf(partnerId)?.pos.length ?? 0) > 1;
      const po =
        headChoices && partnerChoices
          ? joinParts(headPo, partnerPo)
          : partnerChoices && !headChoices
            ? partnerPo
            : headPo;
      return [{ key: step, step, symbol: "doc.text", title: "Prüfungsordnung", ...(po ? { state: po } : {}) }];
    }
    case "track":
      return [
        {
          key: step,
          step,
          symbol: "arrow.triangle.branch",
          title: "Variante",
          state: trackLabel(study.catalog, draft.track),
        },
      ];
    case "about": {
      // Both optional: a row for what was given; on screen beside the step, both, filling in as the student types.
      const name = draft.firstName.trim();
      const noGrade =
        isOtherProgramme(study.profile) || Boolean(study.catalog.composition?.parts.some((part) => part.scale));
      return [
        ...(name || here
          ? [{ key: "firstName", step, symbol: "person" as const, title: "Vorname", ...(name ? { state: name } : {}) }]
          : []),
        // A programme the app doesn't have yet, or a degree with a Fachnote in Punkten, has no Gesamtnote to aim at.
        ...(!noGrade && (draft.targetGrade !== null || here)
          ? [
              {
                key: "targetGrade",
                step,
                symbol: "target" as const,
                title: "Zielnote",
                ...(draft.targetGrade !== null ? { state: typedGrade(draft.targetGrade, study.catalog.grades) } : {}),
              },
            ]
          : []),
      ];
    }
    case "interests":
      return followed || here
        ? [
            {
              key: step,
              step,
              symbol: "person.2",
              title: "Interessen",
              ...(followed ? { state: count(followed, "Gruppe", "Gruppen") } : {}),
            },
          ]
        : [];
    case "storage":
      return [
        {
          key: step,
          step,
          symbol: "folder",
          title: "Unterlagen",
          state: draft.folder ?? storageChoices(deviceWord()).find((c) => c.key === draft.storage)?.label ?? "",
        },
      ];
    default:
      return [];
  }
}

const styles = StyleSheet.create({
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: EDGE },
  hairline: { height: StyleSheet.hairlineWidth },
});
