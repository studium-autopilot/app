/**
 * The rules of a degree made of parts, under its composed catalog's id (`frame:part+part`): the PO and exam procedure of its first
 * part, the grade from the frame, the thesis rules of the first part that has them, the earliest last semester for all exams and
 * the frame's Zusatzleistungen or the parts' together. A module's exam rules and the thesis's are its own part's (`partRules.ts`);
 * these stand for the degree as a whole.
 */
import { frameOf } from "../catalog/frames/index";
import type { StudyRules } from "./types";

/**
 * Each part's Zusatzleistungen under its own cap (KRPO 2021 § 2 Abs. 5 S. 1: "für den jeweiligen Teilstudiengang", up to what its
 * Besonderer Teil allows), so the degree's are their sum, as the composed catalog's `additionalMaxEcts`; unknown where one part's
 * is, without a limit where one part has none.
 */
function partsAdditional(own: readonly StudyRules[]): StudyRules["additional"] {
  const caps = own.map((rules) => rules.additional);
  if (caps.some((cap) => cap === null)) return null;
  const known = caps as NonNullable<StudyRules["additional"]>[];
  const limits = known.map((cap) => cap.maxEcts);
  const maxEcts = limits.some((limit) => limit === null)
    ? null
    : limits.reduce<number>((total, limit) => total + (limit ?? 0), 0);
  return {
    maxEcts,
    wording: "jeder Teil nach seiner eigenen Ordnung, zusammen",
    sources: known.flatMap((cap) => cap.sources),
  };
}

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
  const earliest =
    own
      .flatMap((rules) => (rules.allExamsBy ? [rules.allExamsBy] : []))
      .sort((a, b) => a.studySemester - b.studySemester)[0] ?? null;
  const first = <T>(pick: (rules: StudyRules) => T | null) => own.map(pick).find((value) => value !== null) ?? null;
  const additional = frame.additional
    ? {
        maxEcts: frame.additional.maxEcts,
        sources: frame.additional.sources,
        ...(frame.additional.wording ? { wording: frame.additional.wording } : {}),
      }
    : partsAdditional(own);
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
