/**
 * The first start's Variante belongs to the catalog (PO or composed degree) it was answered for (`AnsweredTrack`), and the screen
 * reads it for the catalog the store holds now. A start tap's move, a part change or sync changes that catalog in
 * a write, and only the snapshot says whether and when it landed: a Variante for another catalog is no answer here and comes back
 * with its catalog, and one picked for the new catalog before an earlier move's write finished stays. The completion keeps it only
 * under its catalog (`completeFirstStart`).
 */
import type { ProgrammeId, TrackChoice } from "@studium-autopilot/core";
import type { AnsweredTrack } from "../../state/store";

/** The Variante held for `catalogId`: the student's pick for it. */
export function heldTrack(catalogId: ProgrammeId, picked: AnsweredTrack | null): TrackChoice | null {
  return picked?.of === catalogId ? picked.id : null;
}
