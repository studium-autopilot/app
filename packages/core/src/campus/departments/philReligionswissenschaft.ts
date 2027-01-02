/**
 * Contacts, pages, building and library of the Institut für Religionswissenschaft. Its pages name neither a Fachschaft nor an
 * Erasmus adviser.
 */
import type { Contact, Place, Portal, Source } from "../types";
import {
  PHIL,
  ZPA,
  brechtbauPlace,
  brechtbauPortal,
  deptLink,
  deptPlace,
  philPruefungsamt,
  philZpaLinks,
  slots,
  tuebingen,
} from "./helpers";

const CHECKED = "2027-01-02";
const DEPARTMENT = "religionswissenschaft";
const RELWISS = `${PHIL}/altertums-und-kunstwissenschaften/institut-fuer-religionswissenschaft`;
const ADDRESS = tuebingen("Nauklerstraße 35");
const source = (url: string) => ({ url, checked: CHECKED });
const readToday = <Entry extends { source: Source }>(entry: Entry): Entry => ({
  ...entry,
  source: { ...entry.source, checked: CHECKED },
});

export const PHIL_RELIGIONSWISSENSCHAFT_CONTACTS: readonly Contact[] = [
  {
    id: "religionswissenschaft-studienfachberatung",
    department: DEPARTMENT,
    name: "Studienberatung Religionswissenschaft",
    about: "Haupt- und Nebenfach; Termine nach Vereinbarung",
    address: ADDRESS,
    room: "Raum 2.06",
    hours: [{ kind: "appointment", slots: [] }],
    people: [
      {
        name: "Dr. Katharina Wilkens",
        role: "Studienberatung",
        email: "katharina.wilkens@uni-tuebingen.de",
        room: "Raum 2.06",
      },
      {
        name: "Isis Mrugalla-Kalmbacher",
        role: "Nachteilsausgleich, Gleichstellung, Ombudsperson",
        email: "isis.mrugalla@uni-tuebingen.de",
        room: "Raum 2.09",
      },
    ],
    email: "katharina.wilkens@uni-tuebingen.de",
    web: `${RELWISS}/studium/`,
    source: source(`${RELWISS}/studium/`),
  },
  {
    id: "religionswissenschaft-sekretariat",
    department: DEPARTMENT,
    name: "Sekretariat Religionswissenschaft",
    about: "Anliegen rund um das Institut",
    address: ADDRESS,
    room: "Raum 3.10",
    hours: [{ kind: "office", slots: [...slots([1, 2], "09:00", "10:00"), ...slots([3], "10:00", "11:00")] }],
    people: [
      {
        name: "Sara Reddavide",
        role: "Sekretariat",
        email: "sekretariat@religwiss.uni-tuebingen.de",
        phone: "+49 7071 29-77156",
        room: "Raum 3.10",
      },
    ],
    email: "sekretariat@religwiss.uni-tuebingen.de",
    phone: "+49 7071 29-77156",
    web: `${RELWISS}/kontakt/`,
    source: source(`${RELWISS}/kontakt/`),
  },
  {
    ...philPruefungsamt(DEPARTMENT, [
      { name: "Angelique Gramm", role: "Religionswissenschaft", phone: "+49 7071 29-75278", room: "Raum 1.25" },
    ]),
    source: source(`${ZPA}/kontakt/`),
  },
];

export const PHIL_RELIGIONSWISSENSCHAFT_LINKS: readonly Portal[] = [
  deptLink(
    DEPARTMENT,
    "studium",
    "Studium Religionswissenschaft",
    "Aufbau, Berufsfelder und Studienangebot des Semesters",
    `${RELWISS}/studium/`,
  ),
  deptLink(
    DEPARTMENT,
    "studienbeginn",
    "Studienbeginn Religionswissenschaft",
    "Einführungen und Termine zum Semesterstart",
    `${RELWISS}/studium/studienbeginn/`,
  ),
  deptLink(
    DEPARTMENT,
    "downloads",
    "Downloads Religionswissenschaft",
    "Modulhandbücher, Anleitung und Kriterien für Hausarbeiten",
    `${RELWISS}/studium/downloads/`,
  ),
  ...philZpaLinks(DEPARTMENT),
].map(readToday);

export const PHIL_RELIGIONSWISSENSCHAFT_PLACES: readonly Place[] = [
  deptPlace(
    DEPARTMENT,
    "nauklerstrasse-35",
    "Nauklerstraße 35",
    "Institut für Religionswissenschaft, Studienberatung und Sekretariat",
    ADDRESS,
    `${RELWISS}/kontakt/`,
  ),
  brechtbauPlace(DEPARTMENT, "Bücher der Religionswissenschaft in der Brechtbau-Bibliothek (1./2. OG)"),
].map(readToday);

export const PHIL_RELIGIONSWISSENSCHAFT_PORTALS: readonly Portal[] = [brechtbauPortal(DEPARTMENT)].map(readToday);
