/** The programme's official documents for Studium's end (Obsidian's "Offizielle Dokumente"); plain, so it tests without React Native. */
import type { ProgrammeCatalog } from "@studium-autopilot/core";

/** The ordinances first, then the plans and handbooks, then what explains them (notices, FAQ, the programme's page). */
const ORDER = [
  "bt",
  "bt2023",
  "bt2020",
  "bt2018",
  "at",
  "brpo",
  "mrpo",
  "krpo",
  "modelPlans",
  "mhb",
  "afmhb",
  "amtlBek",
  "merkblatt",
  "zio",
  "faq",
  "programme",
  "programmePage",
];

export interface OfficialSource {
  title: string;
  url: string;
}

/** Every source of the catalog once (two documents on one download page are two rows), in `ORDER`; unknown ids last, in the catalog's order. */
export function officialSources(catalog: ProgrammeCatalog): OfficialSource[] {
  const rank = (id: string) => (ORDER.includes(id) ? ORDER.indexOf(id) : ORDER.length);
  const seen = new Set<string>();
  return catalog.sources
    .map((source, index) => ({ source, index }))
    .sort((a, b) => rank(a.source.id) - rank(b.source.id) || a.index - b.index)
    .flatMap(({ source }) => {
      const key = `${source.title}|${source.url}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ title: source.title, url: source.url }];
    });
}
