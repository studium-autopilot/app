/**
 * What the contact files of the Medizinische Fakultät's Bachelor and Master programmes, the Graduate Training Centre of
 * Neuroscience and Pharmaceutical Sciences and Technologies share: the faculty's pages, the day they were read, and the builders
 * that stamp an entry with it.
 */
import type { Place, Portal } from "../types";
import { deptLink, deptPlace, tuebingen } from "./helpers";

/** The day these pages were read. */
export const READ = "2027-01-02";
export const MED_FACULTY = "https://www.medizin.uni-tuebingen.de/de/medizinische-fakultaet/studium-und-lehre";
/** The team page of the faculty's Bereich Studium und Lehre: who sits where, with phone and office hours. */
export const TEAM = { url: `${MED_FACULTY}/kontakt`, checked: READ };
/** The university's directory of programmes, which keeps each programme's ordinances and module handbook. */
export const COURSE = "https://uni-tuebingen.de/studium/studienangebot/verzeichnis-der-studiengaenge/detail/course";
export const SILCHERSTRASSE_5 = tuebingen("Silcherstraße 5", "72076");

export const page = (...args: Parameters<typeof deptLink>): Portal => {
  const link = deptLink(...args);
  return { ...link, source: { ...link.source, checked: READ } };
};

export const building = (...args: Parameters<typeof deptPlace>): Place => {
  const place = deptPlace(...args);
  return { ...place, source: { ...place.source, checked: READ } };
};
