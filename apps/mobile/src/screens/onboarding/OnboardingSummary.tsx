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
import { shallowEqual, useSnapshotSelector, type useSnapshot } from "../../state/store";
import { count, joinParts, RowGroup, SettingRow, trackLabel, typedGrade } from "../../ui";
import { PART_MISSING, PART_SLOT_LABEL, partInSlot } from "../settings/profileChoices";
import { OTHER_PROGRAMME_LABEL } from "../settings/programmeText";
import type { OnboardingStep } from "./onboardingSteps";

/** The answers of the first start so far, as the screen holds them until the start completes. */
export interface OnboardingDraft {
  studyStart: SemesterName;
  track: TrackChoice;
  firstName: string;
  /** The Zielnote once the field holds a valid target on the degree's scale, else null. */
  targetGrade: number | null;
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

/** The Studiengang as the student knows it: the app's name for it, or the one they named under "Mein Studiengang fehlt". */
export function programmeName(profile: ReturnType<typeof useSnapshot>["study"]["profile"], missingName: string) {
  return isOtherProgramme(profile)
    ? missingName.trim() || OTHER_PROGRAMME_LABEL
    : PROGRAMMES.find((p) => p.id === programmeOf(profile))?.name;
}

/**
 * "Deine Angaben" during the first start: what the student has answered so far, row by row as Einstellungen' Deine Angaben shows
 * the same things (symbol, name, the answer on its line, the Studiengang's name under it), so the answers look the same here as
 * later. A tap on a row goes back to its step. It stands under the step, where it moves no question down; the Vorname and the
 * Zielnote appear once given, both being optional.
 */
export function OnboardingSummary({
  steps,
  draft,
  onOpen,
}: {
  steps: readonly OnboardingStep[];
  draft: OnboardingDraft;
  onOpen: (step: OnboardingStep) => void;
}) {
  const { study, interests } = useSnapshotSelector((s) => ({ study: s.study, interests: s.interests }), shallowEqual);
  const entries = steps.flatMap((step) => entriesOf(step, draft, study, interests.followedGroups.size));
  if (!entries.length) return null;
  return (
    <RowGroup label="Deine Angaben">
      {entries.map((entry) => (
        <SettingRow
          key={entry.key}
          symbol={entry.symbol}
          title={entry.title}
          {...(entry.state ? { state: entry.state } : {})}
          {...(entry.detail ? { detail: entry.detail } : {})}
          active={Boolean(entry.state ?? entry.detail)}
          onPress={() => onOpen(entry.step)}
        />
      ))}
    </RowGroup>
  );
}

function entriesOf(
  step: OnboardingStep,
  draft: OnboardingDraft,
  study: ReturnType<typeof useSnapshot>["study"],
  followed: number,
): Entry[] {
  switch (step) {
    case "programme": {
      // Nothing before the pick: a profile without a programme would read as EcoBA (`programmeOf`).
      if (study.profile.programme === undefined)
        return [{ key: step, step, symbol: "graduationcap", title: "Studiengang" }];
      const name = programmeName(study.profile, draft.missingName);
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
      // Both optional: a row for what was given.
      const name = draft.firstName.trim();
      const noGrade =
        isOtherProgramme(study.profile) || Boolean(study.catalog.composition?.parts.some((part) => part.scale));
      return [
        ...(name ? [{ key: "firstName", step, symbol: "person" as const, title: "Vorname", state: name }] : []),
        // A programme the app doesn't have yet, or a degree with a Fachnote in Punkten, has no Gesamtnote to aim at.
        ...(!noGrade && draft.targetGrade !== null
          ? [
              {
                key: "targetGrade",
                step,
                symbol: "target" as const,
                title: "Zielnote",
                state: typedGrade(draft.targetGrade, study.catalog.grades),
              },
            ]
          : []),
      ];
    }
    case "interests":
      return followed
        ? [{ key: step, step, symbol: "person.2", title: "Interessen", state: count(followed, "Gruppe", "Gruppen") }]
        : [];
    case "storage":
      return [{ key: step, step, symbol: "folder", title: "Unterlagen", state: draft.folder ?? "" }];
    default:
      return [];
  }
}
