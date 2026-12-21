/** `literatur.json` v1 modules → `ModuleLiterature`, with the UB catalogue link built from the record number or the search words. */
import type { ModuleCode } from "../../moduleCode";
import { compareSemesters } from "../../study/semester/semesterName";
import type { V1Literature } from "../schemas/literature";
import type { LiteratureWork, ModuleLiterature } from "../types";

const CATALOGUE_RECORD = "https://rds-tue.ibs-bw.de/opac/RDSIndexrecord/";
const CATALOGUE_SEARCH = "https://rds-tue.ibs-bw.de/opac/RDSIndex/Search?lookfor=";

function catalogueUrl(work: V1Literature["werke"][number]): string | undefined {
  if (work.katalog) return CATALOGUE_RECORD + work.katalog;
  return work.suche ? CATALOGUE_SEARCH + encodeURIComponent(work.suche).replace(/%20/g, "+") : undefined;
}

export function adaptLiterature(entries: readonly V1Literature[]): ModuleLiterature[] {
  return entries.map((entry) => {
    const works = entry.werke.map((work): LiteratureWork => {
      const url = catalogueUrl(work);
      return {
        id: work.id,
        role: work.rolle,
        citation: work.angabe,
        further: work.abschnitt === "weitere",
        ...(work.spalte ? { column: work.spalte } : {}),
        ...(work.hinweis ? { note: work.hinweis } : {}),
        ...(url ? { catalogueUrl: url } : {}),
        links: work.links.map((l) => ("url" in l ? { text: l.text, url: l.url } : { text: l.text })),
      };
    });
    const columns = works.filter((w) => w.column);
    return {
      moduleCode: entry.code,
      semester: entry.semester,
      source: entry.quelle,
      ...(entry.hinweis ? { note: entry.hinweis } : {}),
      ...(entry.kopf ? { readingHeader: entry.kopf } : {}),
      works,
      reading: entry.lesen.map((row) => ({
        topic: row.zu,
        places: columns.flatMap((w) =>
          row.stellen[w.id] ? [{ workId: w.id, text: row.stellen[w.id] as string }] : [],
        ),
      })),
    };
  });
}

/** The newest list of a module, if any. */
export function literatureOf(lists: readonly ModuleLiterature[], code: ModuleCode): ModuleLiterature | null {
  let newest: ModuleLiterature | null = null;
  for (const list of lists)
    if (list.moduleCode === code && (!newest || compareSemesters(list.semester, newest.semester) > 0)) newest = list;
  return newest;
}
