/**
 * How the app names where a rule stands (docs/screens.md, Prüfungen and Studium): "laut § 22 BRPO 2021" where the ordinance says
 * it, else the document that does ("laut FAQ der Studienfachberatung", "laut Website des Fachbereichs", "laut Musterplan"),
 * and "geschätzt" where the value couldn't be checked against its source. Pure.
 */
import type { RuleSource, Sourced } from "@studium-autopilot/core";
import { joinParts, monthName } from "../../ui/text";

/**
 * Keeps a citation's and a rule's parts on one line (no-break spaces): "§ 22", "Abs. 1", "S. 79", "Nr. 1", "Satz 3", "BRPO 2021",
 * "3 Werktagen", "3. Tag", "2. Semester", "30 ECTS". A line then breaks only between them, never as "S." / "79".
 */
export function tie(text: string): string {
  return text
    .replace(/(§|Abs\.|S\.|Nr\.|Satz|Sätze) (?=\S)/g, "$1\u00a0")
    .replace(/ (?=\d{4}\b)/g, "\u00a0")
    .replace(
      /(\d\.?) (?=(Werktage?n?|Tage?n?|Wochen?|Versuche|Semesters?|Fachsemesters?|Nachkommastellen?|ECTS|CP)\b)/g,
      "$1\u00a0",
    );
}

/** "§ 22 Abs. 1 BRPO 2021", "FAQ der Studienfachberatung (Prüfungen)"; the page added where `withPage` ("…, S. 12"). */
export function sourceName(source: RuleSource, withPage = false): string {
  const name = !source.ref
    ? source.doc
    : source.kind === "ordinance"
      ? `${source.ref} ${source.doc}`
      : `${source.doc} (${source.ref})`;
  return tie(withPage && source.page ? `${name}, ${source.page}` : name);
}

/** The strongest source first: the ordinance, then the office, the model plan, the handbook, a website. */
export function mainSource(rule: Sourced): RuleSource | undefined {
  const order: readonly RuleSource["kind"][] = ["ordinance", "office", "modelPlan", "handbook", "website"];
  return [...rule.sources].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0];
}

/** Short, for a meta line: "laut § 12 BT EcoBA 2023", "laut FAQ der Studienfachberatung", "geschätzt". */
export function ruleBasis(rule: Sourced): string | null {
  if (rule.unconfirmed) return "geschätzt";
  const source = mainSource(rule);
  return source ? `laut ${source.kind === "ordinance" ? sourceName(source) : tie(source.doc)}` : null;
}

/** Every source in full, for the folded rules: "§ 22 Abs. 1 BRPO 2021, S. 12 · FAQ Prüfungsamt". */
export function sourceList(rule: Sourced): string {
  const names = [...new Set(rule.sources.map((source) => sourceName(source, true)))];
  return joinParts(...names, rule.unconfirmed && "nicht bestätigt");
}

/** "im November 2027", "im Juni/Juli 2028": the months from the first one's date on. */
export function monthsText(months: readonly number[], first: string): string {
  if (months.length === 0) return "";
  const year = Number(first.slice(0, 4));
  return `im ${months.map(monthName).join("/")} ${year}`;
}

export interface RuleLine {
  text: string;
  /** "laut § 22 BRPO 2021", "laut FAQ der Studienfachberatung", "geschätzt". */
  basis: string | null;
  /** Every source of the line in full, with pages ("§ 22 Abs. 1 BRPO 2021, S. 79 f."); empty where it has none. */
  sources: string;
}

export interface RuleGroup {
  title: string;
  lines: readonly RuleLine[];
}

/**
 * A rule in words. Its basis comes from `rule`, its sources from `cited`, which may hold more: "Krank: sofort zurücktreten, Attest
 * innerhalb von 3 Werktagen" stands in the ordinance (sofort) and the FAQ (3 Werktage), and its basis names the FAQ's number.
 */
export const ruleLine = (text: string, rule: Sourced | null, cited: Sourced | null = rule): RuleLine => ({
  text: tie(text),
  basis: rule ? ruleBasis(rule) : null,
  sources: cited ? sourceList(cited) : "",
});

/** Several rules' sources as one, unconfirmed if one of them is. */
export function mergedRules(...rules: (Sourced | null | undefined)[]): Sourced {
  const present = rules.filter((rule): rule is Sourced => rule !== null && rule !== undefined);
  return {
    sources: present.flatMap((rule) => rule.sources),
    ...(present.some((rule) => rule.unconfirmed) ? { unconfirmed: true as const } : {}),
  };
}
