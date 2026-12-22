/**
 * The first start's Variante belongs to the catalog (PO or composed degree) it was answered for (`AnsweredTrack`), and the screen
 * reads it for the catalog the store holds now. A start tap's move, a part change, sync or an Obsidian link changes that catalog in
 * a write, and only the snapshot says whether and when it landed: a Variante for another catalog is no answer here and comes back
 * with its catalog, and one picked for the new catalog before an earlier move's write finished stays. The completion keeps it only
 * under its catalog (`completeFirstStart`).
 */
import { programmeOf, type ProgrammeId, type TrackChoice } from "@studium-autopilot/core";
import type { AnsweredTrack } from "../../state/store";
import type { ObsidianAnswers } from "./obsidianLink";

/** The Variante held for `catalogId`: the student's own pick for it, else the one Obsidian answered for it. */
export function heldTrack(
  catalogId: ProgrammeId,
  picked: AnsweredTrack | null,
  fromObsidian: ObsidianAnswers | null,
): TrackChoice | null {
  if (picked?.of === catalogId) return picked.id;
  return fromObsidian?.track !== undefined && obsidianProgramme(fromObsidian) === catalogId ? fromObsidian.track : null;
}

/** Obsidian's answers as they stand for `catalogId`: its Variante only while its catalog is held, so the step asks again. */
export function obsidianFor(catalogId: ProgrammeId, answers: ObsidianAnswers | null): ObsidianAnswers | null {
  if (!answers || answers.track === undefined || obsidianProgramme(answers) === catalogId) return answers;
  return { ...answers, track: undefined };
}

/** The PO an Obsidian link's Variante was answered for: the link's programme (a link carries a Variante only with one). */
const obsidianProgramme = (answers: ObsidianAnswers): ProgrammeId | null =>
  answers.programme === undefined ? null : programmeOf({ programme: answers.programme });
