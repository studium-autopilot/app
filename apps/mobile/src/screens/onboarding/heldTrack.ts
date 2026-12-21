/**
 * The first start's Variante belongs to the PO it was answered for (`AnsweredTrack`), and the screen reads it for the PO the store
 * holds now. A start tap's move, sync or an Obsidian link changes that PO in a write, and only the snapshot says whether and when
 * it landed: a Variante for another PO is no answer here and comes back with its PO, and one picked for the new PO before an
 * earlier move's write finished stays. The completion keeps it only under its PO (`completeFirstStart`).
 */
import { programmeOf, type ProgrammeId, type TrackChoice } from "@studium-autopilot/core";
import type { AnsweredTrack } from "../../state/store";
import type { ObsidianAnswers } from "./obsidianLink";

/** The Variante held for `programme`: the student's own pick for it, else the one Obsidian answered for it. */
export function heldTrack(
  programme: ProgrammeId,
  picked: AnsweredTrack | null,
  fromObsidian: ObsidianAnswers | null,
): TrackChoice | null {
  if (picked?.of === programme) return picked.id;
  return fromObsidian?.track !== undefined && obsidianProgramme(fromObsidian) === programme ? fromObsidian.track : null;
}

/** Obsidian's answers as they stand for `programme`: its Variante only while its programme is held, so the step asks again. */
export function obsidianFor(programme: ProgrammeId, answers: ObsidianAnswers | null): ObsidianAnswers | null {
  if (!answers || answers.track === undefined || obsidianProgramme(answers) === programme) return answers;
  return { ...answers, track: undefined };
}

/** The PO an Obsidian link's Variante was answered for: the link's programme (a link carries a Variante only with one). */
const obsidianProgramme = (answers: ObsidianAnswers): ProgrammeId | null =>
  answers.programme === undefined ? null : programmeOf({ programme: answers.programme });
