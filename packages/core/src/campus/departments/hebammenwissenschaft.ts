/**
 * Contacts, pages and the building of Hebammenwissenschaft (B.Sc. and M.Sc.). The duty rosters, the places and the hospital's times
 * stand in no public page: the entries say where a student gets them.
 */
import type { Contact, Place, Portal } from "../types";
import { tuebingen } from "./helpers";
import { COURSE, MED_FACULTY, TEAM, building, page } from "./medicalFaculty";

const BSC = `${MED_FACULTY}/studiengaenge/hebammenwissenschaft`;
const MSC = `${MED_FACULTY}/studiengaenge/hebammenwissenschaft-master`;
const INSTITUTE =
  "https://www.medizin.uni-tuebingen.de/de/das-klinikum/einrichtungen/institute/gesundheitswissenschaften/hebammenwissenschaft";
const GEISSWEG_13 = tuebingen("Geissweg 13", "72076");

export const HEBAMMENWISSENSCHAFT_CONTACTS: readonly Contact[] = [
  {
    id: "hebammenwissenschaft-studienfachberatung",
    department: "hebammenwissenschaft",
    for: ["bachelor"],
    name: "Studiengangskoordination B.Sc.",
    about: "Studienfachberatung, Studien- und Praxisplan, Praxiseinsätze, auch im Ausland",
    address: GEISSWEG_13,
    room: "Raum U08",
    hours: [],
    people: [{ name: "Leonie Barnstorf", role: "Studiengangskoordination", phone: "+49 7071 29-73623" }],
    email: "hebammen.studium@med.uni-tuebingen.de",
    phone: "+49 7071 29-73623",
    web: BSC,
    source: TEAM,
  },
  {
    id: "hebammenwissenschaft-master-studienfachberatung",
    department: "hebammenwissenschaft",
    for: ["master"],
    name: "Studiengangskoordination M.Sc.",
    about: "Studienfachberatung, Praktikum in FG2, auch im Ausland",
    address: GEISSWEG_13,
    room: "Raum U08",
    hours: [],
    people: [{ name: "Marie-Jeannine Riefert", role: "Studiengangskoordination", phone: "+49 7071 29-87118" }],
    email: "hebammen.master@med.uni-tuebingen.de",
    phone: "+49 7071 29-87118",
    web: MSC,
    source: TEAM,
  },
  {
    id: "hebammenwissenschaft-pruefungsamt",
    department: "hebammenwissenschaft",
    name: "Prüfungsamt Hebammenwissenschaft",
    about: "Prüfungen, Atteste, Anerkennung, im Bachelor auch der Antrag zur staatlichen Prüfung",
    address: GEISSWEG_13,
    room: "Raum U05",
    hours: [],
    people: [{ name: "Bianca Zondler", phone: "+49 7071 29-77921" }],
    email: "exam.gws@med.uni-tuebingen.de",
    phone: "+49 7071 29-77921",
    web: TEAM.url,
    source: TEAM,
  },
];

export const HEBAMMENWISSENSCHAFT_LINKS: readonly Portal[] = [
  page(
    "hebammenwissenschaft",
    "praxis-studium",
    "Praxiseinsätze und Dienstplan",
    "Den Dienstplan gibt der Einsatzort, meist 6 Wochen vorher. In der App steht er nicht",
    BSC,
    ["bachelor"],
  ),
  page(
    "hebammenwissenschaft",
    "kliniken",
    "Kooperationskliniken",
    "Alle Einsatzorte rund um Tübingen",
    `${BSC}/kooperationskliniken`,
    ["bachelor"],
  ),
  page("hebammenwissenschaft", "aktuelles", "Aktuelles B.Sc.", "Meldungen aus dem Studiengang", `${BSC}/news`, [
    "bachelor",
  ]),
  page(
    "hebammenwissenschaft",
    "bachelor-ordnungen",
    "Ordnung und Modulhandbuch",
    "B.Sc. Hebammenwissenschaft, im Verzeichnis der Studiengänge",
    `${COURSE}/hebammenwissenschaft-bachelor-mono/`,
    ["bachelor"],
  ),
  page(
    "hebammenwissenschaft",
    "master-studium",
    "M.Sc. Hebammenwissenschaft und Frauengesundheit",
    "Studienaufbau, Praktikum, Wahlbereich",
    MSC,
    ["master"],
  ),
  page("hebammenwissenschaft", "master-aktuelles", "Aktuelles M.Sc.", "Meldungen aus dem Studiengang", `${MSC}/news`, [
    "master",
  ]),
  page(
    "hebammenwissenschaft",
    "master-ordnungen",
    "Ordnung und Modulhandbuch",
    "M.Sc. Hebammenwissenschaft und Frauengesundheit, im Verzeichnis der Studiengänge",
    `${COURSE}/hebammenwissenschaft-und-frauengesundheit-master/`,
    ["master"],
  ),
  page(
    "hebammenwissenschaft",
    "institut",
    "Abteilung Hebammenwissenschaft",
    "Lehrende und Forschung im Institut für Gesundheitswissenschaften",
    INSTITUTE,
  ),
];

export const HEBAMMENWISSENSCHAFT_PLACES: readonly Place[] = [
  // The university's map has no page for the house; the faculty's team page gives it as the office's address.
  building(
    "hebammenwissenschaft",
    "geissweg-13",
    "Geissweg 13",
    "Studiengangskoordination und Prüfungsamt, Räume U05 und U08",
    GEISSWEG_13,
    TEAM.url,
  ),
];
