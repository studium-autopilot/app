/**
 * The folded "Regeln und Fristen" under the Studienreise (Obsidian's Studienverlauf and Noten & ECTS "Regeln"): the steps the
 * diamonds mark, in the order they come, with the date the path gives them, then the Gesamtnote and Zusatzleistungen. Each
 * with its source; only what the programme's rules have (`studyRulesOf`), nothing borrowed from another programme. Pure.
 */
import {
  studyRulesOf,
  thesisRulesOf,
  trackByStart,
  formsGesamtnote,
  unitOf,
  type Milestone,
  type MilestoneKind,
  type PartAdditional,
  type PartAllExamsBy,
  type Sourced,
  type StudyData,
  type StudyProgress,
} from "@studium-autopilot/core";
import { count, fullDate, monthName } from "../../ui/text";
import { mergedRules, ruleLine, type RuleGroup, type RuleLine } from "../model/rules";
import { NO_GESAMTNOTE, noGesamtnoteRule } from "./gradeScalesNote";
import type { MilestoneName } from "./journeyModel";

/** "(2028)" or "(31.03.2031)" from the milestone the path shows, nothing where it has none (a summer start). */
function when(milestone: Milestone | undefined, asYear: boolean): string {
  if (!milestone) return "";
  return ` (${asYear ? milestone.date.slice(0, 4) : fullDate(milestone.date)})`;
}

const partName = (catalog: StudyData["catalog"], partId: string) =>
  catalog.composition?.parts.find((part) => part.id === partId)?.name ?? partId;

/** Part-scoped all-exams exception lines, grouping parts that share identical exception wording. */
function partExceptionLines(catalog: StudyData["catalog"], byPart: readonly PartAllExamsBy[] | undefined): RuleLine[] {
  if (!byPart || byPart.length === 0) return [];
  const grouped: { parts: string[]; wording: string; rules: Sourced[] }[] = [];
  for (const entry of byPart) {
    const name = partName(catalog, entry.part);
    const existing = grouped.find((item) => item.wording === entry.wording);
    if (existing) {
      existing.parts.push(name);
      existing.rules.push(entry);
    } else {
      grouped.push({ parts: [name], wording: entry.wording, rules: [entry] });
    }
  }
  return grouped.map(({ parts, wording, rules }) => ruleLine(`${parts.join(", ")}: ${wording}`, mergedRules(...rules)));
}

function partAdditionalText(catalog: StudyData["catalog"], entry: PartAdditional): string {
  const name = partName(catalog, entry.part);
  if (entry.maxEcts === null) return `${name}: ohne Obergrenze`;
  if (entry.maxEcts === 0) return `${name}: keine vorgesehen`;
  return `${name}: bis zu ${entry.maxEcts} ECTS`;
}

export function studyRuleGroups(study: StudyData, progress: StudyProgress, milestoneName: MilestoneName): RuleGroup[] {
  const rules = studyRulesOf(study.catalog.id);
  if (!rules) return [];
  const milestone = (kind: MilestoneKind) => progress.milestones.find((m) => m.kind === kind);
  const groups: RuleGroup[] = [];
  const add = (title: string, text: string, rule: Sourced) => groups.push({ title, lines: [ruleLine(text, rule)] });

  const track = rules.trackChoice;
  if (track && study.catalog.tracks.length > 1 && !trackByStart(study.catalog)) {
    const text = track.wording ?? `Bis zum Beginn des ${track.studySemester}. Fachsemesters`;
    add(milestoneName("chooseTrack"), `${text}${when(milestone("chooseTrack"), false)}`, track);
  }
  const abroad = rules.abroadApplication;
  if (abroad) {
    const months = (abroad.months ?? []).map(monthName).join("/");
    add(
      milestoneName("abroadApplication"),
      `Im ${months} des ${abroad.studySemester}. Fachsemesters${when(milestone("abroadApplication"), true)}. ${abroad.wording}`,
      abroad,
    );
  }
  // The part's that holds the thesis, in a degree made of parts (a Lehramt subject's BT sets its admission).
  const thesis = study.catalog.composition ? thesisRulesOf(study.catalog, study.profile.track) : rules.thesis;
  if (thesis?.allocation) {
    const { allocation } = thesis;
    const months = (allocation.months ?? []).map(monthName).join("/");
    add(
      milestoneName("thesisAllocation"),
      `Im ${months} ab dem ${allocation.studySemester}. Fachsemester${when(milestone("thesisAllocation"), true)}. ${allocation.wording}`,
      allocation,
    );
  }
  if (thesis?.admission) add(`${milestoneName("thesis")}: Zulassung`, thesis.admission.wording, thesis.admission);
  const final = rules.allExamsBy;
  if (final) {
    const extension = final.wording ? `; ${final.wording}` : "";
    const baseLine = ruleLine(
      `Alle Prüfungen bis zum Ende des ${final.studySemester}. Fachsemesters${when(milestone("allExams"), false)}${extension}, sonst erlischt der Prüfungsanspruch`,
      final,
    );
    groups.push({
      title: milestoneName("allExams"),
      lines: [baseLine, ...partExceptionLines(study.catalog, final.byPart)],
    });
  }
  // What the programme's own ordinance sets beyond these steps, each under its own title (a Staatsexamen's exams and admission).
  for (const rule of rules.further ?? []) add(rule.title, rule.wording, rule);
  if (unitOf(study.catalog) === "proof") {
    const { total } = progress.ects;
    const text = `Die App zählt ${total} Leistungen, jede als eine. Die Studienordnung selbst nennt keine Gesamtzahl`;
    groups.push({ title: "Leistungen", lines: [{ text, basis: null, sources: "" }] });
  }
  const { grade, additional } = rules;
  const decimals =
    grade.decimals === 1 ? "eine Nachkommastelle" : count(grade.decimals, "Nachkommastelle", "Nachkommastellen");
  // The app cuts every average (Philip, 12.11., as § 19 Abs. 3 Satz 3 BRPO 2021 does for module grades); where the ordinance
  // doesn't say so for the Gesamtnote (`cut` null: § 35 cites Satz 2), the line says that too.
  const gradeLine = ruleLine(
    unitOf(study.catalog) === "proof" && !formsGesamtnote(study.catalog)
      ? grade.wording
      : `${grade.wording}; ${decimals}, abgeschnitten${grade.cut ? "" : " (für die Gesamtnote sagt die Ordnung das nicht ausdrücklich)"}`,
    grade,
  );
  // A degree with a Fachnote in Punkten forms none (`OverallGrade.mixedScales`): the reason beside the frame's rule.
  const apart = study.catalog.composition?.parts.some((part) => part.scale)
    ? [ruleLine(NO_GESAMTNOTE, noGesamtnoteRule(study.catalog))]
    : [];
  groups.push({ title: "Gesamtnote", lines: [gradeLine, ...apart] });
  if (additional) {
    const byPartText = additional.byPart?.length
      ? additional.byPart.map((entry) => partAdditionalText(study.catalog, entry)).join(", ")
      : null;
    const note = byPartText ?? additional.wording;
    const wording = note ? ` (${note})` : "";
    const amount =
      additional.maxEcts === null
        ? byPartText
          ? "Über den Abschluss hinaus möglich"
          : "Über den Abschluss hinaus möglich, die Ordnung nennt keine Obergrenze"
        : `Bis zu ${additional.maxEcts} ECTS über den Abschluss hinaus`;
    // A cap of 0 is an ordinance that allows none (MRPO § 2 Abs. 5 leaves them to the Besonderer Teil): no amount, no grade.
    const text =
      additional.maxEcts === 0
        ? `Keine über den Abschluss hinaus vorgesehen${wording}`
        : `${amount}${wording}; sie zählen nicht in die Note`;
    add("Zusatzleistungen", text, additional);
  }
  return groups;
}
