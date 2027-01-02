/**
 * Contacts, study links, buildings and libraries of Klassische Archäologie (Schloss Hohentübingen) and Musikwissenschaft (Pfleghof),
 * two institutes of the Fachbereich Altertums- und Kunstwissenschaften.
 */
import type { Contact, Place, Portal } from "../types";
import { PHIL, deptLink, deptPlace, deptPortal, philPruefungsamt, philZpaLinks, slots, tuebingen } from "./helpers";

const KLA = `${PHIL}/altertums-und-kunstwissenschaften/institut-fuer-klassische-archaeologie`;
const MWI = `${PHIL}/altertums-und-kunstwissenschaften/musikwissenschaftliches-institut`;
const KLA_BACHELOR = `${KLA}/studium/studiengaenge/bachelor-klassische-archaeologie-haupt-und-nebenfach/`;
const CHECKED = "2027-01-02";
const SCHLOSS = tuebingen("Burgsteige 11", "72070");
const PFLEGHOF = tuebingen("Schulberg 2", "72070");

export const PHIL_ARCH_MUSIC_CONTACTS: readonly Contact[] = [
  {
    id: "klassische-archaeologie-studienfachberatung",
    department: "klassische-archaeologie",
    name: "Studienfachberatung Klassische Archäologie",
    about: "Studienplanung, Anrechnung und Anerkennung (B.A. und M.A.)",
    address: SCHLOSS,
    room: "Schloss Hohentübingen, Zimmer 152",
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Dr. Martin Dorka Moreno",
        role: "Studienfachberatung",
        email: "martin.dorka-moreno@uni-tuebingen.de",
        phone: "+49 7071 29-74367",
        room: "Zimmer 152",
      },
    ],
    email: "martin.dorka-moreno@uni-tuebingen.de",
    phone: "+49 7071 29-74367",
    web: KLA_BACHELOR,
    source: { url: KLA_BACHELOR, checked: CHECKED },
  },
  philPruefungsamt("klassische-archaeologie", [
    { name: "Angelique Gramm", role: "Klassische Archäologie", phone: "+49 7071 29-75278", room: "Raum 1.25" },
  ]),
  {
    id: "klassische-archaeologie-fachschaft",
    department: "klassische-archaeologie",
    name: "Fachschaft Klassische Archäologie",
    about: "Studentische Vertretung am Institut",
    address: SCHLOSS,
    room: "Kaffeeecke des Instituts",
    hours: [{ kind: "meeting", slots: slots([5], "16:00"), room: "Kaffeeecke" }],
    email: "fsklarchotuebingen@gmx.de",
    web: `${KLA}/studium/fachschaft/`,
    source: { url: `${KLA}/studium/fachschaft/`, checked: CHECKED },
  },
  {
    id: "musikwissenschaft-studienfachberatung",
    department: "musikwissenschaft",
    name: "Studienfachberatung Musikwissenschaft",
    about: "Studienplanung, Anrechnung und Anerkennung",
    address: PFLEGHOF,
    room: "Pfleghof, Raum 1.01",
    hours: [{ kind: "appointment", slots: slots([4], "14:00", "16:00") }],
    people: [
      {
        name: "Niels Pfeffer M.A.",
        role: "Studienfachberatung",
        email: "studienberatung@mwi.uni-tuebingen.de",
        phone: "+49 7071 29-74021",
        room: "Raum 1.01",
      },
    ],
    email: "studienberatung@mwi.uni-tuebingen.de",
    phone: "+49 7071 29-74021",
    web: `${MWI}/studium/beratung/`,
    source: { url: `${MWI}/studium/beratung/`, checked: CHECKED },
  },
  philPruefungsamt("musikwissenschaft", [
    { name: "Lisa-Marie van Wiele", role: "Musikwissenschaft", phone: "+49 7071 29-72573", room: "Raum 1.25" },
  ]),
  {
    id: "musikwissenschaft-sekretariat",
    department: "musikwissenschaft",
    name: "Sekretariat Musikwissenschaft",
    about: "Allgemeine Fragen zum Institut",
    address: PFLEGHOF,
    hours: [{ kind: "office", slots: [...slots([1, 3], "13:00", "15:00"), ...slots([2, 4], "10:00", "12:00")] }],
    email: "musik@uni-tuebingen.de",
    phone: "+49 7071 29-72414",
    web: `${MWI}/institut/kontakt/`,
    source: { url: `${MWI}/institut/kontakt/`, checked: CHECKED },
  },
  {
    id: "musikwissenschaft-fachschaft",
    department: "musikwissenschaft",
    name: "Fachschaft Musikwissenschaft",
    about: "Studentische Vertretung am Institut",
    address: PFLEGHOF,
    hours: [],
    email: "fachschaft@mwi.uni-tuebingen.de",
    web: `${MWI}/institut/fachschaft/`,
    source: { url: `${MWI}/institut/fachschaft/`, checked: CHECKED },
  },
  {
    id: "musikwissenschaft-auslandsbuero",
    department: "musikwissenschaft",
    name: "Erasmus+ Musikwissenschaft",
    about: "Auslandssemester: 9 bis 12 Monate vorher melden",
    address: PFLEGHOF,
    room: "Pfleghof, Raum 1.01",
    hours: [{ kind: "appointment", slots: slots([4], "14:00", "16:00") }],
    people: [
      {
        name: "Niels Pfeffer M.A.",
        role: "Erasmuskoordination",
        email: "niels.pfeffer@uni-tuebingen.de",
        phone: "+49 7071 29-74021",
        room: "Raum 1.01",
      },
    ],
    email: "niels.pfeffer@uni-tuebingen.de",
    phone: "+49 7071 29-74021",
    web: `${MWI}/studium/erasmus/`,
    source: { url: `${MWI}/studium/erasmus/`, checked: CHECKED },
  },
];

export const PHIL_ARCH_MUSIC_LINKS: readonly Portal[] = [
  deptLink(
    "klassische-archaeologie",
    "bachelor",
    "B.A. Klassische Archäologie",
    "Aufbau von Haupt- und Nebenfach, Sprachkenntnisse und Beratung",
    KLA_BACHELOR,
    ["bachelor", "minor"],
  ),
  deptLink(
    "klassische-archaeologie",
    "master",
    "M.A. Klassische Archäologie",
    "Aufbau, Profillinien und Bewerbung",
    `${KLA}/studium/studiengaenge/master-klassische-archaeologie/`,
    ["master"],
  ),
  deptLink(
    "klassische-archaeologie",
    "downloads",
    "Downloads Klassische Archäologie",
    "Modulhandbücher 2021 und 2012, Ordnungen, Eigenständigkeitserklärung",
    `${KLA}/studium/downloads/`,
  ),
  ...philZpaLinks("klassische-archaeologie"),
  deptLink(
    "musikwissenschaft",
    "studierende",
    "Für Studierende",
    "Anmeldung der Abschlussarbeit, Vorlagen für Bescheinigungen, Vorwoche",
    `${MWI}/studium/fuer-studierende/`,
  ),
  deptLink(
    "musikwissenschaft",
    "bachelor",
    "B.A. Musikwissenschaft",
    "Aufbau von Haupt- und Nebenfach",
    `${MWI}/studium/bachelor/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "musikwissenschaft",
    "master",
    "M.A. Musikwissenschaft",
    "Aufbau, Profillinien und verlangte Sprachkenntnisse",
    `${MWI}/studium/master/`,
    ["master"],
  ),
  deptLink(
    "musikwissenschaft",
    "erasmus",
    "Erasmus+ Musikwissenschaft",
    "Partneruniversitäten und Ablauf; 9 bis 12 Monate vorher melden",
    `${MWI}/studium/erasmus/`,
  ),
  ...philZpaLinks("musikwissenschaft"),
];

export const PHIL_ARCH_MUSIC_PLACES: readonly Place[] = [
  deptPlace(
    "klassische-archaeologie",
    "schloss",
    "Schloss Hohentübingen",
    "Institut für Klassische Archäologie, Bereichsbibliothek Schloss Nord",
    SCHLOSS,
    `${KLA}/institut/bibliothek/`,
  ),
  deptPlace(
    "musikwissenschaft",
    "pfleghof",
    "Pfleghof",
    "Musikwissenschaftliches Institut und Bibliothek",
    PFLEGHOF,
    `${MWI}/institut/kontakt/`,
  ),
];

export const PHIL_ARCH_MUSIC_PORTALS: readonly Portal[] = [
  deptPortal(
    "klassische-archaeologie",
    "bibliothek",
    "Bereichsbibliothek Schloss Nord",
    "Schloss Hohentübingen · Präsenzbibliothek",
    `${KLA}/institut/bibliothek/`,
  ),
  deptPortal(
    "musikwissenschaft",
    "bibliothek",
    "Bibliothek Musikwissenschaft",
    "Pfleghof, Schulberg 2 · Präsenzbibliothek",
    `${MWI}/institut/bibliothek/`,
  ),
];
