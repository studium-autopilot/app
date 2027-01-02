/**
 * Shared helpers, URL bases and cross-department builders for the non-WiWi departments under `campus/departments/`.
 * Every URL and fact here was checked live on `CHECKED` (`2026-12-22`) unless an entry names its own day.
 */
import type { Address, Contact, OfficeHours, Person, Place, Portal, WeeklySlot } from "../types";

export const CHECKED = "2026-12-22";

export const MAPS = "https://uni-tuebingen.de/universitaet/standort-und-anfahrt/lageplaene";
export const ZPA = "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt";
export const ZPA_MNF = `${ZPA}/naturwissenschaftliche-faecher-und-mathematik`;
export const ZPA_WISO = `${ZPA}/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien`;
export const ZPA_PHIL = `${ZPA}/geisteswissenschaftliche-faecher`;
export const MNF = "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche";
export const WISO_SOZ =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften";
export const PHIL = "https://uni-tuebingen.de/fakultaeten/philosophische-fakultaet/fachbereiche";
export const EVTHEOL = "https://uni-tuebingen.de/fakultaeten/evangelisch-theologische-fakultaet";
/** A page of the Seminar für Religionswissenschaft und Judaistik. */
export const judaistikPage = (path: string) =>
  `${EVTHEOL}/lehrstuehle-und-institute/religionswissenschaft-und-judaistik/religionswissenschaft-und-judaistik/${path}`;
export const JURA = "https://uni-tuebingen.de/fakultaeten/juristische-fakultaet";
export const TUESE =
  "https://uni-tuebingen.de/einrichtungen/zentrale-einrichtungen/tuebingen-school-of-education-tuese";
export const UB_MORG =
  "https://uni-tuebingen.de/einrichtungen/universitaetsbibliothek/ueber-uns/profil-mission/campus-morgenstelle";
export const BRECHTBAU_BIB = `${PHIL}/neuphilologie/brechtbau-bibliothek/`;
export const WISOPOL_BIB_HOURS =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft/fb-wiwi/einrichtungen-wirtschaftswissenschaft/bibliothek/bibliothek/";

export const tuebingen = (street: string, postcode = "72074"): Address => ({ street, postcode, city: "Tübingen" });

/** "10:00" → minutes after midnight. */
function minute(clock: string): number {
  const [h = "0", m = "0"] = clock.split(":");
  return Number(h) * 60 + Number(m);
}

/** One slot on each of `weekdays` (1 = Monday). */
export function slots(weekdays: readonly number[], start: string, end?: string): WeeklySlot[] {
  return weekdays.map((weekday) =>
    end === undefined ? { weekday, start: minute(start) } : { weekday, start: minute(start), end: minute(end) },
  );
}

/** Shared ZPA Studierenden Service Point counter (Wilhelmstraße 19, Raum 0.01) + appointment by mail. */
export const ZPA_COUNTER_HOURS: readonly OfficeHours[] = [
  { kind: "counter", slots: slots([1, 2, 3, 4], "10:00", "12:00"), room: "Raum 0.01" },
  { kind: "mail", slots: [] },
];

export const deptLink = (
  department: string,
  suffix: string,
  name: string,
  about: string,
  url: string,
  only?: Portal["for"],
  checked = CHECKED,
): Portal => ({
  id: `${department}-${suffix}`,
  department,
  name,
  about,
  url,
  ...(only ? { for: only } : {}),
  source: { url, checked },
});

export const deptPlace = (
  department: string,
  suffix: string,
  name: string,
  about: string,
  address: Address,
  sourceUrl: string,
  hours?: readonly WeeklySlot[],
): Place => ({
  id: `${department}-${suffix}`,
  department,
  name,
  about,
  address,
  ...(hours ? { hours } : {}),
  source: { url: sourceUrl, checked: CHECKED },
});

export const deptPortal = (
  department: string,
  suffix: string,
  name: string,
  about: string,
  url: string,
  only?: Portal["for"],
): Portal => ({
  id: `${department}-${suffix}`,
  department,
  name,
  about,
  url,
  ...(only ? { for: only } : {}),
  source: { url, checked: CHECKED },
});

/** ZPA Geisteswissenschaftliche Fächer contact shared by the Philosophische Fakultät departments. */
export const philPruefungsamt = (department: string, people: readonly Person[]): Contact => ({
  id: `${department}-pruefungsamt`,
  department,
  name: "Prüfungsamt (ZPA)",
  about: "Prüfungsanmeldung, Leistungsverbuchung, Abschlussarbeiten",
  address: tuebingen("Wilhelmstraße 19"),
  hours: ZPA_COUNTER_HOURS,
  people,
  email: "pa@philosophie.uni-tuebingen.de",
  web: `${ZPA_PHIL}/`,
  source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
});

/** Shared ZPA Geisteswissenschaften links (Prüfungsordnungen + Prüfungsamt). */
export const philZpaLinks = (department: string): readonly Portal[] => [
  deptLink(
    department,
    "ordnungen",
    "Prüfungsordnungen & Modulhandbücher",
    "Aktuelle Ordnungen und Modulhandbücher (ZPA)",
    `${ZPA_PHIL}/pruefungsordnungen-und-modulhandbuecher/aktuell/`,
  ),
  deptLink(
    department,
    "pruefungsamt",
    "Prüfungsamt Geisteswissenschaften",
    "Zuständigkeiten, Fristen und Formulare (ZPA)",
    `${ZPA_PHIL}/`,
  ),
];

const BRECHTBAU_HOURS: readonly WeeklySlot[] = [
  ...slots([1, 2, 3, 4, 5], "09:00", "22:00"),
  ...slots([6, 7], "10:00", "18:00"),
];

/** Neuphilologikum (Brechtbau) with Brechtbau-Bibliothek hours, shared by departments housed there. */
export const brechtbauPlace = (department: string, about: string): Place =>
  deptPlace(
    department,
    "brechtbau",
    "Neuphilologikum (Brechtbau)",
    about,
    tuebingen("Wilhelmstraße 50"),
    `${BRECHTBAU_BIB}ueber-uns/kontakt/`,
    BRECHTBAU_HOURS,
  );

export const brechtbauPortal = (department: string): Portal =>
  deptPortal(department, "bibliothek", "Brechtbau-Bibliothek", "Wilhelmstraße 50, 1. und 2. OG", BRECHTBAU_BIB);

/** PCB-Bib and Bereichsbibliothek Naturwissenschaften at Campus Morgenstelle. */
export const morgenstelleLibPortals = (department: string): readonly Portal[] => [
  deptPortal(
    department,
    "pcb-bib",
    "PCB-Bib",
    "Morgenstelle 16 · Mo–Fr 8:00–16:00 (Kartenleser bis 19:45)",
    `${UB_MORG}/pcb-bib/`,
  ),
  deptPortal(
    department,
    "bb-nawi",
    "Bereichsbibliothek Naturwissenschaften",
    "Morgenstelle 16 · Mo–Fr 8:00–16:30 (Kartenleser bis 19:45)",
    `${UB_MORG}/bereichsbibliothek-naturwissenschaften/`,
  ),
];
