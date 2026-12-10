import { chosenTrack, isOtherProgramme, type TrackChoice } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useActions, useSnapshot } from "../../state/store";
import { freeGrade } from "../../ui/format";
import { trackLabel } from "../../ui/labels";
import { MenuRow } from "../../ui/MenuRow";
import { RowGroup } from "../../ui/RowGroup";
import { useNow } from "../model/useNow";
import { studyStartChoices, trackChoices } from "./profileChoices";
import { programmeName } from "./programmeText";
import { SettingRow, useMenuSymbol } from "./SettingRow";

/** The Urlaubssemester row's state: none, the one semester, or how many. */
function leaveWord(leave: readonly string[]): string {
  if (!leave.length) return "Keine";
  return leave.length === 1 ? (leave[0] ?? "") : `${leave.length} Semester`;
}

/**
 * Deine Angaben: the Vorname on its own, then the study: Studiengang with its Variante under it (a Variante the programme decides
 * alone is greyed there), Studienbeginn, Urlaubssemester and Zielnote; for a programme the app doesn't have yet its name in the
 * student's words (`programmeName`), without Variante and Zielnote. Each row changes only its own setting, in a pull-down where
 * there are a few choices, else in a sheet with that one field.
 */
export function ProfileSettings() {
  const { study, settings } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const profile = study.profile;
  const programme = programmeName(profile, settings.programmeRequest);
  const other = isOtherProgramme(profile);
  const tracks = trackChoices(study.catalog);
  const track = chosenTrack(study.catalog, profile.track);
  const studyStartSymbol = useMenuSymbol("calendar", Boolean(profile.studyStart));
  const trackSymbol = useMenuSymbol("arrow.triangle.branch", track !== undefined && track !== "open");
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
        <SettingRow symbol="graduationcap" title="Studiengang" detail={programme} active={Boolean(programme)} onPress={() => router.push("/studiengang")} />
        {other ? null : tracks.length ? (
          <MenuRow<TrackChoice>
            symbol={trackSymbol}
            title="Variante"
            value={track ?? "open"}
            options={tracks}
            onChange={(choice) => void actions.updateProfile({ track: choice })}
            detail="Deine Spezialisierung im Studiengang"
          />
        ) : (
          // The programme has one Variante: nothing to choose, so the row is greyed under the Studiengang that decides it.
          <SettingRow symbol="arrow.triangle.branch" title="Variante" state={trackLabel(study.catalog, profile.track)} detail="Dein Studiengang hat nur diese eine" disabled />
        )}
        <MenuRow
          symbol={studyStartSymbol}
          title="Studienbeginn"
          value={profile.studyStart}
          placeholder="Eintragen"
          options={studyStartChoices(today, profile.studyStart).map((s) => ({ key: s, label: s }))}
          onChange={(studyStart) => void actions.updateProfile({ studyStart })}
          detail="Ab hier zählen deine Fachsemester"
        />
        <SettingRow
          symbol="sun.max"
          title="Urlaubssemester"
          state={leaveWord(profile.leaveSemesters)}
          detail="Zählen nicht als Fachsemester"
          active={profile.leaveSemesters.length > 0}
          onPress={() => router.push("/urlaubssemester")}
        />
        {/* A programme the app doesn't have yet has no Gesamtnote to aim at. */}
        {other ? null : (
          <SettingRow
            symbol="target"
            title="Zielnote"
            state={profile.targetGrade !== undefined ? freeGrade(profile.targetGrade) : "Eintragen"}
            detail="Studium zeigt, welcher Schnitt dafür nötig ist"
            tone={profile.targetGrade !== undefined ? "muted" : "accent"}
            active={profile.targetGrade !== undefined}
            onPress={() => router.push("/zielnote")}
          />
        )}
      </RowGroup>
    </>
  );
}
