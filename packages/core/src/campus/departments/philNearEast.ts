/**
 * Contacts, study links, buildings and libraries of the Institut für die Kulturen des Alten Orients (Ägyptologie, Vorderasiatische
 * Archäologie) and of Islamwissenschaft, whose Bachelor and Master two departments in two buildings have run since February 2026.
 */
import type { Contact, Place, Portal } from "../types";
import { PHIL, deptLink, deptPlace, deptPortal, philPruefungsamt, philZpaLinks, slots, tuebingen } from "./helpers";

const IANES = `${PHIL}/altertums-und-kunstwissenschaften/institut-fuer-die-kulturen-des-alten-orients-ianes`;
const ISLAM = `${PHIL}/asien-orient-wissenschaften/orient-islamwissenschaft`;
const ISLAM_BACHELOR = `${ISLAM}/abteilung/islamwissenschaft`;
const ISLAM_MASTER = `${ISLAM}/abteilung/islamische-geschichte-und-kultur`;
const LIBRARY_NORD =
  "https://uni-tuebingen.de/einrichtungen/universitaetsbibliothek/ueber-uns/profil-mission/bereichsbibliothek-schloss-nord/";
const CHECKED = "2027-01-02";
const SCHLOSS = tuebingen("Burgsteige 11", "72070");
const THEOLOGICUM = tuebingen("Liebermeisterstraße 12", "72076");
const WILHELMSTRASSE_113 = tuebingen("Wilhelmstraße 113");

/** The entry with the day these pages were read, which is later than the other departments'. */
const read = <T extends Place | Portal>(entry: T): T => ({ ...entry, source: { ...entry.source, checked: CHECKED } });

export const PHIL_NEAR_EAST_CONTACTS: readonly Contact[] = [
  {
    id: "ianes-studienfachberatung",
    department: "ianes",
    name: "Studienfachberatung am IANES",
    about: "Studienplanung, Anerkennung und Auslandssemester, je Fach eine Person",
    address: SCHLOSS,
    room: "Schloss Hohentübingen",
    hours: [
      { kind: "appointment", slots: [], who: "Prof. Dr. Christian Leitz" },
      { kind: "office", slots: slots([2], "10:00", "11:00"), who: "Prof. Dr. Peter Miglus" },
    ],
    people: [
      {
        name: "Prof. Dr. Christian Leitz",
        role: "Ägyptologie",
        email: "christian.leitz@uni-tuebingen.de",
        phone: "+49 7071 29-78529",
        room: "Zimmer 145",
      },
      {
        name: "Prof. Dr. Peter Miglus",
        role: "Vorderasiatische Archäologie",
        email: "peter.miglus@uni-tuebingen.de",
        phone: "+49 7071 29-78530",
      },
    ],
    web: `${IANES}/studium/studium/studienfachberatung/`,
    source: { url: `${IANES}/studium/studium/studienfachberatung/`, checked: CHECKED },
  },
  philPruefungsamt("ianes", [
    { name: "Angelique Gramm", role: "IANES", phone: "+49 7071 29-75278", room: "Raum 1.25" },
  ]),
  {
    id: "ianes-fachschaft",
    department: "ianes",
    name: "Fachschaft IANES",
    about: "Studentische Vertretung der Fächer am Institut",
    address: SCHLOSS,
    hours: [],
    email: "fs-ianes@gmx.de",
    web: `${IANES}/institut/fachschaft/`,
    source: { url: `${IANES}/institut/fachschaft/`, checked: CHECKED },
  },
  {
    id: "islamwissenschaft-studienfachberatung",
    department: "islamwissenschaft",
    for: ["bachelor", "minor"],
    name: "Studienfachberatung B.A. SGKNO",
    about: "Studienplanung und Sprachwahl. Scheine gibt das Geschäftszimmer aus",
    address: THEOLOGICUM,
    room: "Theologicum, 2. OG, Raum 227",
    hours: [
      {
        kind: "office",
        slots: [...slots([2, 4], "11:00", "13:00"), ...slots([3], "12:00", "13:00")],
        who: "Geschäftszimmer",
      },
    ],
    people: [
      {
        name: "Patricia Stasch, M.A.",
        role: "Geschäftszimmer",
        email: "administration-ba@sgkno.uni-tuebingen.de",
        phone: "+49 7071 29-75276",
        room: "Raum 227",
      },
    ],
    email: "studienberatung@sgkno.uni-tuebingen.de",
    web: `${ISLAM_BACHELOR}/`,
    source: { url: `${ISLAM_BACHELOR}/`, checked: CHECKED },
  },
  {
    id: "islamwissenschaft-master-studienfachberatung",
    department: "islamwissenschaft",
    for: ["master"],
    name: "Geschäftszimmer M.A. Islamwissenschaft",
    about: "Fragen zum Studium. Die Studienfachberatung gibt Termine nach Vereinbarung",
    address: WILHELMSTRASSE_113,
    room: "Raum 104",
    hours: [{ kind: "office", slots: slots([1, 2, 3, 4], "09:00", "12:00") }],
    people: [
      { name: "Dr. Claudia Holzinger", role: "Geschäftszimmer" },
      {
        name: "Prof. Dr. Heidrun Eichner",
        role: "Studienfachberatung",
        email: "heidrun.eichner@uni-tuebingen.de",
        phone: "+49 7071 29-78533",
        room: "Raum 109",
      },
      {
        name: "Prof. Dr. Regula Forster",
        role: "Studienfachberatung",
        email: "regula.forster@uni-tuebingen.de",
        phone: "+49 7071 29-78531",
        room: "Raum 105",
      },
    ],
    email: "admin-middleeast@aoi.uni-tuebingen.de",
    phone: "+49 7071 29-72676",
    web: `${ISLAM_MASTER}/team/`,
    source: { url: `${ISLAM_MASTER}/team/`, checked: CHECKED },
  },
  philPruefungsamt("islamwissenschaft", [
    { name: "Nguyen", role: "Islamwissenschaft", phone: "+49 7071 29-77085", room: "Raum 1.31" },
  ]),
  {
    id: "islamwissenschaft-fachschaft",
    department: "islamwissenschaft",
    name: "Fachschaft Orient- und Islamwissenschaft",
    about: "Studentische Vertretung, Mailingliste und Veranstaltungen",
    hours: [],
    email: "orientfachschaft@googlemail.com",
    web: `${ISLAM}/abteilung/fachschaft/`,
    source: { url: `${ISLAM}/abteilung/fachschaft/`, checked: CHECKED },
  },
  {
    id: "islamwissenschaft-auslandsbuero",
    department: "islamwissenschaft",
    for: ["master"],
    name: "Erasmus+ & CIVIS Islamwissenschaft",
    about: "Auslandssemester, Sprachkurse und Praktika im Ausland",
    address: WILHELMSTRASSE_113,
    hours: [],
    email: "exchange-middleeast@aoi.uni-tuebingen.de",
    web: `${ISLAM_MASTER}/studium/ma-islamwissenschaft-islamic-and-middle-eastern-studies-deutscher-studiengang/`,
    source: {
      url: `${ISLAM_MASTER}/studium/ma-islamwissenschaft-islamic-and-middle-eastern-studies-deutscher-studiengang/`,
      checked: CHECKED,
    },
  },
];

export const PHIL_NEAR_EAST_LINKS: readonly Portal[] = [
  deptLink(
    "ianes",
    "aegyptologie-studium",
    "Ägyptologie",
    "Aufbau von Haupt- und Nebenfach, verlangte Sprachen",
    `${IANES}/studium/studiengaenge/aegyptologie/`,
  ),
  deptLink(
    "ianes",
    "vorderasiatische-archaeologie-studium",
    "Vorderasiatische Archäologie",
    "Aufbau von Haupt- und Nebenfach",
    `${IANES}/studium/studiengaenge/vorderasiatische-archaeologie-und-palaestina-archaeologie/`,
  ),
  deptLink(
    "ianes",
    "ausland",
    "Auslandssemester am IANES",
    "Empfohlen sind ein bis zwei Semester, vorher mit Learning Agreement",
    `${IANES}/studium/studium/international/`,
  ),
  deptLink("ianes", "aktuelles", "Aktuelles am IANES", "Meldungen und Hinweise zu Kursen", `${IANES}/institut/`),
  ...philZpaLinks("ianes"),
  deptLink(
    "islamwissenschaft",
    "bachelor",
    "B.A. SGKNO",
    "Hauptfach: Aufbau und Sprachen ab dem 2. Studienjahr",
    `${ISLAM_BACHELOR}/studium/ba-studiengaenge/ba-sgkno-hf/`,
    ["bachelor"],
  ),
  deptLink(
    "islamwissenschaft",
    "minor",
    "Nebenfach SGKNO",
    "Aufbau und die zwei Wege ab dem 3. Semester",
    `${ISLAM_BACHELOR}/studium/ba-studiengaenge/ba-sgkno-nf/`,
    ["minor"],
  ),
  deptLink(
    "islamwissenschaft",
    "bachelor-aktuelles",
    "Abteilung für Islamwissenschaft",
    "Hinweise zum Semester, Sprechzeiten",
    `${ISLAM_BACHELOR}/`,
    ["bachelor", "minor"],
  ),
  deptLink(
    "islamwissenschaft",
    "master",
    "M.A. Islamwissenschaft",
    "Deutscher Studiengang und English Track",
    `${ISLAM_MASTER}/studium/`,
    ["master"],
  ),
  deptLink(
    "islamwissenschaft",
    "master-aktuelles",
    "Islamische Geschichte und Kultur",
    "Vorträge und Hinweise der Abteilung",
    `${ISLAM_MASTER}/`,
    ["master"],
  ),
  ...philZpaLinks("islamwissenschaft"),
].map(read);

export const PHIL_NEAR_EAST_PLACES: readonly Place[] = [
  deptPlace(
    "ianes",
    "schloss",
    "Schloss Hohentübingen",
    "Institut für die Kulturen des Alten Orients, Bereichsbibliothek Schloss Nord",
    SCHLOSS,
    LIBRARY_NORD,
    slots([1, 2, 3, 4, 5], "09:00", "17:00"),
  ),
  deptPlace(
    "islamwissenschaft",
    "liebermeisterstrasse-12",
    "Liebermeisterstraße 12 (Theologicum)",
    "Abteilung für Islamwissenschaft, 2. OG: der B.A. SGKNO",
    THEOLOGICUM,
    `${ISLAM_BACHELOR}/`,
  ),
  deptPlace(
    "islamwissenschaft",
    "wilhelmstrasse-113",
    "Wilhelmstraße 113",
    "Fachbibliothek, Abteilung für Islamische Geschichte und Kultur: der M.A.",
    WILHELMSTRASSE_113,
    `${ISLAM}/fachbibliothek/`,
    [
      ...slots([1], "09:00", "15:30"),
      ...slots([2], "09:00", "12:00"),
      ...slots([3], "09:00", "16:30"),
      ...slots([4], "09:00", "12:00"),
    ],
  ),
].map(read);

export const PHIL_NEAR_EAST_PORTALS: readonly Portal[] = [
  deptPortal(
    "ianes",
    "bibliothek",
    "Bereichsbibliothek Schloss Nord",
    "Schloss Hohentübingen · Mo–Fr 9:00–17:00",
    LIBRARY_NORD,
  ),
  deptPortal(
    "islamwissenschaft",
    "bibliothek",
    "Fachbibliothek Islamwissenschaft",
    "Wilhelmstraße 113 · Mo–Do, freitags zu",
    `${ISLAM}/fachbibliothek/`,
  ),
].map(read);
