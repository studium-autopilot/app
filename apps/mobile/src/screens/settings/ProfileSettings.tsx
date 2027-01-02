import {
  choosesThesisPart,
  chosenTrack,
  degreeOf,
  familyOf,
  headedDegree,
  isOtherProgramme,
  partSlot,
  poChoices,
  programmeOf,
  PROGRAMMES,
  targetOn,
  type ProgrammeId,
  type TrackChoice,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { targetRowDetail } from "../study/targetText";
import { useNow } from "../model/useNow";
import {
  PART_MISSING,
  PART_SLOT_LABEL,
  partInSlot,
  poDetail,
  poLabel,
  studyStartChoices,
  trackChoices,
} from "./profileChoices";
import { programmeName } from "./programmeText";
import { MenuRow, RowGroup, SettingRow, trackLabel, typedGrade, useMenuSymbol } from "../../ui";

/** The Urlaubssemester row's state: none, the one semester, or how many. */
function leaveWord(leave: readonly string[]): string {
  if (!leave.length) return "Keine";
  return leave.length === 1 ? (leave[0] ?? "") : `${leave.length} Semester`;
}

const poOf = (id: ProgrammeId | undefined) => PROGRAMMES.find((programme) => programme.id === id)?.po;

/**
 * Deine Angaben: the Vorname on its own, then the study: Studiengang with its Prüfungsordnung (only where the study start leaves
 * a choice), the second part of a degree made of parts (Nebenfach, zweites Fach: its name, "Noch nicht in der App" where the app
 * has none, "Wählen" for a profile from before parts, which stays a single programme until the student chooses), and its Variante
 * under it (a Variante the programme decides alone is greyed there; where the Lehramt degree's only choice is the subject that
 * carries the thesis, "Abschlussarbeit"), Studienbeginn, Urlaubssemester and
 * Zielnote; for a programme the app doesn't have yet its name in the student's words (`programmeName`), without Variante and
 * Zielnote. Each row changes only its own setting, in a pull-down where there are a few choices, else in a sheet with that one
 * field.
 */
export function ProfileSettings() {
  const { study, settings } = useSnapshotSelector((s) => ({ study: s.study, settings: s.settings }), shallowEqual);
  const actions = useActions();
  const { today } = useNow();
  const profile = study.profile;
  const target = targetOn(study.catalog.grades, profile.targetGrade);
  const programme = programmeName(profile, settings.programmeRequest);
  const other = isOtherProgramme(profile);
  const tracks = trackChoices(study.catalog);
  const track = chosenTrack(study.catalog, profile.track);
  const studyStartSymbol = useMenuSymbol("calendar", Boolean(profile.studyStart));
  const trackSymbol = useMenuSymbol("arrow.triangle.branch", track !== undefined && track !== "open");
  const poSymbol = useMenuSymbol("doc.text", true);
  const programmeId = programmeOf(profile);
  // The POs the study start allows, and the student's own also where it no longer fits, so the row still shows it.
  const poOptionsFor = (id: ProgrammeId | undefined) => {
    const fam = id ? familyOf(id) : undefined;
    if (!fam || fam.pos.length < 2) return [];
    const choices = poChoices(fam, profile.studyStart, today);
    const own = fam.pos.find((p) => p.id === id);
    return (own && !choices.includes(own) ? [own, ...choices] : choices).map((p) => ({
      key: p.id,
      label: poLabel(fam, p),
    }));
  };
  const poOptions = other ? [] : poOptionsFor(programmeId);
  const degree = other ? null : headedDegree(profile);
  const slot = degree && partSlot(degree.frame);
  const composed = degreeOf(profile);
  const partner = composed ? partInSlot(composed) : undefined;
  const partnerIndex = composed && partner ? composed.parts.indexOf(partner) : -1;
  const partnerPoOptions = partner ? poOptionsFor(partner) : [];
  const headPartName = PROGRAMMES.find((p) => p.id === programmeId)?.part?.name;
  const partName =
    partner === undefined ? PART_MISSING : (PROGRAMMES.find((p) => p.id === partner)?.part?.name ?? partner);
  const thesis = composed !== null && choosesThesisPart(composed.frame);
  const mixedScales = Boolean(study.catalog.composition?.parts.some((part) => part.scale));
  const bothPos = poOptions.length > 1 && partnerPoOptions.length > 1;
  return (
    <>
      <RowGroup>
        <SettingRow
          symbol="person"
          title="Vorname"
          detail="Für die Begrüßung auf Heute"
          state={profile.firstName ?? "Eintragen"}
          tone={profile.firstName ? "muted" : "accent"}
          active={Boolean(profile.firstName)}
          onPress={() => router.push("/vorname")}
        />
      </RowGroup>
      <RowGroup label="Studium">
        <SettingRow
          symbol="graduationcap"
          title="Studiengang"
          detail={programme}
          active={Boolean(programme)}
          onPress={() => router.push("/studiengang")}
        />
        {slot ? (
          <SettingRow
            symbol="book.closed"
            title={PART_SLOT_LABEL[slot.role]}
            {...(composed ? { detail: partName } : { state: "Wählen", tone: "accent" as const })}
            active={partner !== undefined}
            onPress={() => router.push("/teilfach")}
          />
        ) : null}
        {poOptions.length > 1 ? (
          <MenuRow<ProgrammeId>
            symbol={poSymbol}
            title={bothPos && headPartName ? `Prüfungsordnung (${headPartName})` : "Prüfungsordnung"}
            value={programmeId}
            options={poOptions}
            // Written only while the profile still is this family and its start allows the PO (`choosePo`).
            onChange={(po) => void actions.study.choosePo(po)}
            detail={poDetail(poOf(programmeId), today, composed && !bothPos ? headPartName : null)}
          />
        ) : null}
        {partner && partnerIndex >= 0 && partnerPoOptions.length > 1 ? (
          <MenuRow<ProgrammeId>
            symbol={poSymbol}
            title={bothPos ? `Prüfungsordnung (${partName})` : "Prüfungsordnung"}
            value={partner}
            options={partnerPoOptions}
            // Written only while the partner slot still holds this family and the start allows the PO (`choosePartPo`).
            onChange={(po) => void actions.study.choosePartPo(partnerIndex, po)}
            detail={bothPos ? poDetail(poOf(partner), today) : poDetail(poOf(partner), today, partName, partName)}
          />
        ) : null}
        {other ? null : tracks.length ? (
          <MenuRow<TrackChoice>
            symbol={trackSymbol}
            title={thesis ? "Abschlussarbeit" : "Variante"}
            value={track ?? "open"}
            options={tracks}
            onChange={(choice) => void actions.study.updateProfile({ track: choice })}
            detail={thesis ? "Das Fach, in dem du sie schreibst" : "Deine Spezialisierung im Studiengang"}
          />
        ) : (
          // The programme has one Variante: nothing to choose, so the row is greyed under the Studiengang that decides it.
          <SettingRow
            symbol="arrow.triangle.branch"
            title="Variante"
            state={trackLabel(study.catalog, profile.track)}
            detail="Dein Studiengang hat nur diese eine"
            disabled
          />
        )}
        <MenuRow
          symbol={studyStartSymbol}
          title="Studienbeginn"
          value={profile.studyStart}
          placeholder="Eintragen"
          options={studyStartChoices(today, profile.studyStart).map((s) => ({ key: s, label: s }))}
          // The write takes the stored PO along (`writeProfile`): one the old start put the student under follows the new start,
          // one they chose stays while the new start allows it. Not the PO shown here, which sync may have changed meanwhile.
          onChange={(studyStart) => void actions.study.updateProfile({ studyStart })}
          detail="Ab hier zählen deine Fachsemester"
        />
        <SettingRow
          symbol="airplane"
          title="Urlaubssemester"
          state={leaveWord(profile.leaveSemesters)}
          detail="Zählen nicht als Fachsemester"
          active={profile.leaveSemesters.length > 0}
          onPress={() => router.push("/urlaubssemester")}
        />
        {/* A programme the app doesn't have yet, or a degree with a Fachnote in Punkten, has no Gesamtnote to aim at. */}
        {other || mixedScales ? null : (
          <SettingRow
            symbol="target"
            title="Zielnote"
            state={target !== undefined ? typedGrade(target, study.catalog.grades) : "Eintragen"}
            detail={targetRowDetail(study.catalog)}
            tone={target !== undefined ? "muted" : "accent"}
            active={target !== undefined}
            onPress={() => router.push("/zielnote")}
          />
        )}
      </RowGroup>
    </>
  );
}
