/**
 * Contacts, pages and buildings of Nano-Science (B.Sc. and M.Sc.), which Biologie, Chemie and Physik run together: it has a
 * Prüfungsamt, a coordinator per degree and a Studienkommission of its own, and takes part in Biologie's Erasmus places.
 */
import type { Contact, Place, Portal } from "../types";
import { MAPS, MNF, ZPA_COUNTER_HOURS, deptLink, deptPlace, morgenstelleLibPortals, slots, tuebingen } from "./helpers";

/** The day these pages were read. */
const READ = "2027-01-02";
const NANO = `${MNF}/biologie/studium/nano-science`;
const BACHELOR = `${NANO}/bachelor-nano-science`;
const MASTER = `${NANO}/master-nano-science`;
const COORDINATION = `${NANO}/ansprechpartner/studiengangskoordination/`;
const OFFICE = `${NANO}/ansprechpartner/pruefungsamt/`;
const ERASMUS = `${MNF}/biologie/studium/international/studieren-im-ausland/erasmus/`;
const COUNCIL = "https://www.nano-science.uni-tuebingen.de/fachschaft-wer-sind-wir/";
const A_BAU = tuebingen("Auf der Morgenstelle 18", "72076");
const C_BAU = tuebingen("Auf der Morgenstelle 10", "72076");
const ZMBP = tuebingen("Auf der Morgenstelle 32", "72076");

export const NANO_SCIENCE_CONTACTS: readonly Contact[] = [
  {
    id: "nano-science-studienfachberatung",
    department: "nano-science",
    for: ["bachelor"],
    name: "Studienberatung B.Sc. Nano-Science",
    about: "Betreuung im Bachelor und Mentorenprogramm",
    address: ZMBP,
    room: "Raum 6P19",
    hours: [{ kind: "appointment", slots: [] }],
    people: [
      {
        name: "Dr. Anita Jannasch",
        role: "Koordination Bachelor",
        email: "anita.jannasch@zmbp.uni-tuebingen.de",
        phone: "+49 7071 29-78735",
      },
    ],
    email: "anita.jannasch@zmbp.uni-tuebingen.de",
    phone: "+49 7071 29-78735",
    web: COORDINATION,
    source: { url: COORDINATION, checked: READ },
  },
  {
    id: "nano-science-master-studienfachberatung",
    department: "nano-science",
    for: ["master"],
    name: "Studienberatung M.Sc. Nano-Science",
    about: "Betreuung im Master, Fokusmodule Chemie, Masterseminar und Anmeldung der Masterarbeit",
    address: A_BAU,
    room: "Raum 9A07",
    hours: [{ kind: "appointment", slots: [] }],
    people: [
      {
        name: "Dr. Claudio Schrenk",
        role: "Koordination Master",
        email: "claudio.schrenk@uni-tuebingen.de",
        phone: "+49 7071 29-76217",
      },
    ],
    email: "claudio.schrenk@uni-tuebingen.de",
    phone: "+49 7071 29-76217",
    web: COORDINATION,
    source: { url: COORDINATION, checked: READ },
  },
  {
    id: "nano-science-koordination",
    department: "nano-science",
    name: "Studiengangskoordination Nano-Science",
    about: "Übergeordnete Fragen zum Studiengang, BAföG und Bewerbung",
    address: ZMBP,
    room: "Raum 6X17",
    hours: [{ kind: "appointment", slots: [] }],
    people: [
      {
        name: "Dr. Üner Kolukisaoglu",
        role: "Leitung der Studiengangskoordination",
        email: "uener.kolukisaoglu@zmbp.uni-tuebingen.de",
        phone: "+49 7071 29-73095",
      },
    ],
    email: "uener.kolukisaoglu@zmbp.uni-tuebingen.de",
    phone: "+49 7071 29-73095",
    web: COORDINATION,
    source: { url: COORDINATION, checked: READ },
  },
  {
    id: "nano-science-bachelorarbeit",
    department: "nano-science",
    for: ["bachelor"],
    name: "Anmeldung der Bachelorarbeit",
    about: "Bestätigung vor Beginn der Arbeit, in den Anmeldesprechstunden auf der Seite",
    address: A_BAU,
    room: "Raum 9A07",
    hours: [],
    people: [{ name: "Dr. Claudio Schrenk", email: "claudio.schrenk@uni-tuebingen.de", phone: "+49 7071 29-76217" }],
    email: "claudio.schrenk@uni-tuebingen.de",
    phone: "+49 7071 29-76217",
    web: `${BACHELOR}/anmeldung-bachelorarbeit/`,
    source: { url: `${BACHELOR}/anmeldung-bachelorarbeit/`, checked: READ },
  },
  {
    id: "nano-science-independent-studies",
    department: "nano-science",
    for: ["master"],
    name: "Independent Studies (M8)",
    about: "Fragen zum Modul, auch zu Projekten im Ausland",
    address: C_BAU,
    room: "Raum PN2 N52",
    hours: [
      { kind: "office", slots: slots([3], "13:00", "14:00") },
      { kind: "appointment", slots: [] },
    ],
    people: [
      {
        name: "Prof. Dr. Hans Joachim Schöpe",
        role: "Modul Independent Studies",
        email: "hans-joachim.schoepe@uni-tuebingen.de",
        phone: "+49 7071 29-77080",
      },
    ],
    email: "hans-joachim.schoepe@uni-tuebingen.de",
    phone: "+49 7071 29-77080",
    web: COORDINATION,
    source: { url: COORDINATION, checked: READ },
  },
  {
    id: "nano-science-pruefungsamt",
    department: "nano-science",
    name: "Prüfungsamt Nano-Science (ZPA)",
    about: "Prüfungen, Atteste und Abschlussarbeiten B.Sc. und M.Sc.",
    address: tuebingen("Wilhelmstraße 19"),
    hours: [...ZPA_COUNTER_HOURS, { kind: "appointment", slots: [], room: "Raum 1.22" }],
    people: [
      {
        name: "Tatjana Damberg",
        role: "B.Sc. und M.Sc. Nano-Science",
        email: "pruefungsamt.nano-science@uni-tuebingen.de",
        phone: "+49 7071 29-76165",
        room: "Raum 1.22",
      },
    ],
    email: "pruefungsamt.nano-science@uni-tuebingen.de",
    phone: "+49 7071 29-76165",
    web: OFFICE,
    source: { url: OFFICE, checked: READ },
  },
  {
    // The Fachschaft's pages name no room and no meeting, so no address.
    id: "nano-science-fachschaft",
    department: "nano-science",
    name: "Fachschaft Nano-Science",
    about: "Studierendenvertretung, Ersti-Einführung und Buddy-Programm",
    hours: [{ kind: "mail", slots: [] }],
    email: "fs.nano-science@uni-tuebingen.de",
    web: COUNCIL,
    source: { url: COUNCIL, checked: READ },
  },
  {
    id: "nano-science-auslandsbuero",
    department: "nano-science",
    name: "Erasmus+ Biologie und Nano-Science",
    about: "Erasmus-Plätze der Biologie, auch für Nano-Science (Bewerbung über ILIAS bis 31. Januar)",
    address: tuebingen("Auf der Morgenstelle 28", "72076"),
    room: "Raum E5A28",
    hours: [],
    people: [{ name: "Dr. Matthias Stoll", role: "Erasmus-Koordination", email: "beratung@biologie.uni-tuebingen.de" }],
    email: "beratung@biologie.uni-tuebingen.de",
    phone: "+49 7071 29-76860",
    web: ERASMUS,
    source: { url: ERASMUS, checked: READ },
  },
];

const link = (...args: Parameters<typeof deptLink> extends [string, ...infer Rest] ? Rest : never): Portal => {
  const portal = deptLink("nano-science", ...args);
  return { ...portal, source: { ...portal.source, checked: READ } };
};

export const NANO_SCIENCE_LINKS: readonly Portal[] = [
  link(
    "bachelor-studienbeginn",
    "Studienbeginn B.Sc. Nano-Science",
    "Einführung, Vorkurs Mathematik und Mentorenprogramm",
    `${BACHELOR}/studiumsbeginn/`,
    ["bachelor"],
  ),
  link(
    "master-studienbeginn",
    "Studienbeginn M.Sc. Nano-Science",
    "Startveranstaltung und erste Schritte",
    `${MASTER}/studiumsbeginn/`,
    ["master"],
  ),
  link(
    "bachelor-ordnungen",
    "Ordnungen und Modulhandbuch",
    "B.Sc. Nano-Science, alte und neue Prüfungsordnung",
    `${BACHELOR}/ordnungen/`,
    ["bachelor"],
  ),
  link(
    "master-ordnungen",
    "Ordnungen und Modulhandbuch",
    "M.Sc. Nano-Science, mit den Listen für die Fokusmodule",
    `${MASTER}/ordnungen/`,
    ["master"],
  ),
  link(
    "bachelor-aktuelles",
    "Aktuelle Änderungen",
    "Ersetzte und verlegte Veranstaltungen im Bachelor",
    `${BACHELOR}/aktuelle-aenderungen/`,
    ["bachelor"],
  ),
  link(
    "master-aktuelles",
    "Aktuelle Änderungen",
    "Ersetzte und verlegte Veranstaltungen im Master",
    `${MASTER}/aktuelle-aenderungen/`,
    ["master"],
  ),
  link(
    "bachelor-downloads",
    "Anmeldung der Bachelorarbeit",
    "Leitfaden, Formular und Anmeldesprechstunden",
    `${BACHELOR}/anmeldung-bachelorarbeit/`,
    ["bachelor"],
  ),
  link(
    "master-downloads",
    "Anmeldung der Masterarbeit",
    "Leitfaden und Formular",
    `${MASTER}/anmeldung-masterarbeit/`,
    ["master"],
  ),
  link("seminar-studium", "Masterseminar (M9)", "Ablauf und Vortragstermine", `${MASTER}/masterseminar/`, ["master"]),
  link(
    "independent-studium",
    "Independent Studies (M8)",
    "Formulare, Mentoren und Merkblatt zum Auslandsaufenthalt",
    `${MASTER}/independent-studies/`,
    ["master"],
  ),
  link("aktuelles", "Aktuelles Nano-Science", "Meldungen aus dem Studiengang", `${NANO}/aktuelles/`),
];

export const NANO_SCIENCE_PLACES: readonly Place[] = [
  deptPlace(
    "nano-science",
    "morgenstelle-32",
    "ZMBP (Biologie)",
    "Studienberatung Bachelor und Studiengangskoordination",
    ZMBP,
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-32/`,
  ),
  deptPlace(
    "nano-science",
    "morgenstelle-18",
    "A-Bau (Chemie)",
    "Studienberatung Master und Anmeldung der Abschlussarbeiten",
    A_BAU,
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-18/`,
  ),
  deptPlace(
    "nano-science",
    "morgenstelle-10",
    "C-Bau (Physik)",
    "Independent Studies, Studiendekan",
    C_BAU,
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-10/`,
  ),
];

export const NANO_SCIENCE_PORTALS: readonly Portal[] = morgenstelleLibPortals("nano-science");
