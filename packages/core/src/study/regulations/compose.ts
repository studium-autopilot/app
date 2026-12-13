/**
 * The rules of a degree made of parts, under its composed catalog's id (`frame:part+part`): the PO and exam procedure of its first
 * part, the grade from the frame, the thesis rules of the first part that has them (a Lehramt subject's say for which subject
 * they hold), the earliest last semester for all exams and the frame's or the parts' Zusatzleistungen.
 */
import { frameOf } from "../catalog/frames/index";
import type { StudyRules } from "./types";

/** The frame and part ids of a composed catalog id; null for a catalog's own id. */
export function composedParts(catalogId: string): { frame: string; parts: string[] } | null {
  const at = catalogId.indexOf(":");
  if (at < 0) return null;
  return { frame: catalogId.slice(0, at), parts: catalogId.slice(at + 1).split("+") };
}

export function composedRules(catalogId: string, ruleOf: (id: string) => StudyRules | null): StudyRules | null {
  const ids = composedParts(catalogId);
  const frame = ids && frameOf(ids.frame);
  if (!ids || !frame) return null;
  const parts = ids.parts.map(ruleOf);
  const [head] = parts;
  if (!head || parts.some((rules) => rules === null)) return null;
  const own = parts as StudyRules[];
  const earliest = own.flatMap((rules) => (rules.allExamsBy ? [rules.allExamsBy] : [])).sort((a, b) => a.studySemester - b.studySemester)[0] ?? null;
  const first = <T>(pick: (rules: StudyRules) => T | null) => own.map(pick).find((value) => value !== null) ?? null;
  const additional = frame.additional
    ? { maxEcts: frame.additional.maxEcts, sources: frame.additional.sources, ...(frame.additional.wording ? { wording: frame.additional.wording } : {}) }
    : head.additional;
  const { weights: _weights, unweighed: _unweighed, ...grade } = frame.grade;
  return {
    catalogId,
    po: head.po,
    procedure: head.procedure,
    allExamsBy: earliest,
    trackChoice: first((rules) => rules.trackChoice),
    thesis: first((rules) => rules.thesis),
    abroadApplication: first((rules) => rules.abroadApplication),
    grade,
    additional,
  };
}
