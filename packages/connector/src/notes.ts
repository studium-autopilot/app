/**
 * The words `study_progress` puts beside its numbers: notes a result carries only where they apply, and the names of a degree's
 * parts. The tools' descriptions and hints stay in text.ts.
 */
import type { PartRole } from "@studium-autopilot/core";

/** Sentences a result carries only where they apply, so that its numbers aren't read as more than they are. */
export const NOTES = {
  moduleDeadlines: "Not an Orientierungsprüfung: deadlines the regulations set for passing certain modules (Fristmodule).",
  partsLeftOut: "Computed without parts_left_out, which the app doesn't have yet: current, outlook and needs aren't the degree's Gesamtnote.",
} as const;

/** A degree's parts as `study_progress` names them, in the terms the student's regulations use. */
export const PART_ROLE_NAMES: Readonly<Record<PartRole, string>> = { major: "Hauptfach", minor: "Nebenfach", subject: "Zweites Fach", education: "Bildungswissenschaften" };
