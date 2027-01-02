/**
 * Contacts, study links, building and library of the Institut für Naturwissenschaftliche Archäologie: the Nebenfächer
 * Naturwissenschaftliche Archäologie and Paläoanthropologie, M.Sc. Archaeological Sciences and Human Evolution (ASHE) and M.Sc.
 * Palaeolithic Archaeology (ART-W).
 */
import type { Contact, Place, Portal } from "../types";
import { MNF, deptLink, deptPlace, deptPortal, tuebingen } from "./helpers";

const INA = `${MNF}/geowissenschaften/arbeitsgruppen/urgeschichte-naturwissenschaftliche-archaeologie`;
const ASHE = `${INA}/studium/akademische-studiengaenge/masters/msc-ashe`;
const PALAEOLITHIC = `${INA}/studium/akademische-studiengaenge/masters/msc-palaeolithic-archaeology/`;
const DEPARTMENT = "naturwissenschaftliche-archaeologie";
const CHECKED = "2027-01-02";
const SCHLOSS = tuebingen("Burgsteige 11", "72070");

export const MATHNAT_ARCHAEOLOGY_CONTACTS: readonly Contact[] = [
  {
    id: `${DEPARTMENT}-studienfachberatung`,
    department: DEPARTMENT,
    name: "Studienfachberatung INA",
    about: "Studiengangskoordination: Studienplanung, Modulwahl, allgemeine Fragen",
    address: SCHLOSS,
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Natasha Singh",
        role: "Studiengangskoordination",
        email: "studiengangskoordination.ina@ifu.uni-tuebingen.de",
      },
      {
        name: "Prof. Dr. Christopher Miller",
        role: "Koordination der Bachelor-Nebenfächer (Hölderlinstraße 12)",
        email: "christopher.miller@uni-tuebingen.de",
        phone: "+49 7071 29-76511",
        for: ["minor"],
      },
      {
        name: "Prof. Nicholas J. Conard, Ph.D.",
        role: "Studiendekan",
        email: "nicholas.conard@uni-tuebingen.de",
        phone: "+49 7071 29-72416",
        room: "Raum 101",
        for: ["master"],
      },
    ],
    email: "studiengangskoordination.ina@ifu.uni-tuebingen.de",
    web: `${INA}/studium/studienberatung/`,
    source: { url: `${INA}/studium/studienberatung/`, checked: CHECKED },
  },
  {
    id: `${DEPARTMENT}-palaeolithic`,
    department: DEPARTMENT,
    programmes: ["msc-palaeolithic-archaeology"],
    name: "Beratung Palaeolithic Archaeology",
    about: "Studienplanung im gemeinsamen Master mit Rom und Aix-Marseille (ART-W)",
    address: SCHLOSS,
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Dr. Flavia Venditti", role: "Beratung ART-W", email: "flavia.venditti@uni-tuebingen.de" }],
    email: "flavia.venditti@uni-tuebingen.de",
    web: PALAEOLITHIC,
    source: { url: PALAEOLITHIC, checked: CHECKED },
  },
  {
    id: `${DEPARTMENT}-pruefungsamt`,
    department: DEPARTMENT,
    name: "Prüfungsamt Naturwiss. Archäologie",
    about: "Scheine, Transcript, Anmeldung der Masterarbeit, Nachweis des Nebenfachs",
    address: tuebingen("Wilhelmstraße 19"),
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Tatjana Damberg", email: "pruefungsamt.nwa@uni-tuebingen.de" }],
    email: "pruefungsamt.nwa@uni-tuebingen.de",
    web: `${INA}/ina/pruefungsamt/`,
    source: { url: `${INA}/ina/pruefungsamt/`, checked: CHECKED },
  },
  {
    id: `${DEPARTMENT}-fachschaft`,
    department: DEPARTMENT,
    for: ["master"],
    name: "Fachschaft NWA",
    about: "Studentische Vertretung des M.Sc. ASHE",
    address: SCHLOSS,
    hours: [],
    email: "nwafachschaft@gmail.com",
    web: `${ASHE}/fachschaft/`,
    source: { url: `${ASHE}/fachschaft/`, checked: CHECKED },
  },
];

export const MATHNAT_ARCHAEOLOGY_LINKS: readonly Portal[] = [
  deptLink(
    DEPARTMENT,
    "nwa-minor",
    "Nebenfach Naturwiss. Archäologie",
    "Aufbau, Fachnote, Modulhandbuch und Prüfungsordnung",
    `${INA}/studium/akademische-studiengaenge/bachelors/bachelor-teilstudiengang-nebenfach-nwa/`,
    ["minor", "bachelor"],
  ),
  deptLink(
    DEPARTMENT,
    "palaeoanthropologie-minor",
    "Nebenfach Paläoanthropologie",
    "Modulhandbuch mit den Prüfungsformen (nur mit Uni-Login)",
    `${INA}/studium/akademische-studiengaenge/bachelors/bachelor-teilstudiengang-nebenfach-palaeoanthropologie/`,
    ["minor", "bachelor"],
  ),
  deptLink(
    DEPARTMENT,
    "ashe-master",
    "ASHE: Information for Students",
    "Modulhandbuch, Ordnung und Formulare des M.Sc. ASHE",
    `${ASHE}/information-for-students/`,
    ["master"],
  ),
  deptLink(
    DEPARTMENT,
    "palaeolithic-master",
    "M.Sc. Palaeolithic Archaeology",
    "Aufbau, Partneruniversitäten und Kontakte (ART-W)",
    PALAEOLITHIC,
    ["master"],
  ),
  deptLink(
    DEPARTMENT,
    "pruefungsamt",
    "Prüfungsamt Naturwissenschaftliche Archäologie",
    "Scheinausgabe, Transcript und Abschlussarbeiten",
    `${INA}/ina/pruefungsamt/`,
  ),
];

export const MATHNAT_ARCHAEOLOGY_PLACES: readonly Place[] = [
  deptPlace(
    DEPARTMENT,
    "schloss",
    "Schloss Hohentübingen",
    "Ältere Urgeschichte und Quartärökologie, Bibliothek",
    SCHLOSS,
    `${INA}/studium/bibliotheken/`,
  ),
  deptPlace(
    DEPARTMENT,
    "hoelderlinstrasse-12",
    "Hölderlinstraße 12",
    "Archäobotanik, Zooarchäologie, Geoarchäologie, Paläogenetik",
    tuebingen("Hölderlinstraße 12"),
    `${INA}/`,
  ),
  deptPlace(
    DEPARTMENT,
    "ruemelinstrasse-23",
    "Rümelinstraße 23",
    "Paläoanthropologie",
    tuebingen("Rümelinstraße 23", "72070"),
    `${INA}/`,
  ),
];

export const MATHNAT_ARCHAEOLOGY_PORTALS: readonly Portal[] = [
  deptPortal(
    DEPARTMENT,
    "bibliothek",
    "Bibliothek Ältere Urgeschichte",
    "Schloss Hohentübingen · Öffnungszeiten auf der Seite",
    `${INA}/studium/bibliotheken/`,
  ),
];
