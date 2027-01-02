/**
 * Whom and what a student of the Staatsexamen Pharmazie looks for: the Pharmazeutisches Institut's Prüfungsamt for the Erster
 * Abschnitt, its secretariat for the proofs of the Zweiter, the Landesprüfungsamt, which decides on P2 and P3, and Moodle, where the
 * institute keeps most of its courses' files. The Fachschaft is left out: its domain had lapsed on the day of the check.
 */
import type { Contact, OfficeHours, Place, Portal } from "../types";
import { morgenstelleLibPortals, slots, tuebingen, ZPA } from "./helpers";

const CHECKED = "2027-01-02";
const department = "pharmazie";
const INSTITUTE =
  "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/pharmaziebiochemie/teilbereich-pharmazie-pharmazeutisches-institut";
const STUDY = `${INSTITUTE}/studium-der-pharmazie-staatsexamen`;
const LPA = "https://rp.baden-wuerttemberg.de/themen/bildung/ausbildung/ausbildung-pharmazie";
const HOUSE = tuebingen("Auf der Morgenstelle 8", "72076");
/** The department also runs a Master, whose students have an adviser and pages of their own. */
const ONLY: Portal["for"] = ["stateExam"];
const BY_APPOINTMENT: readonly OfficeHours[] = [{ kind: "appointment", slots: [] }];

export const PHARMAZIE_STATE_EXAM_CONTACTS: readonly Contact[] = [
  {
    id: "pharmazie-staatsexamen-pruefungsamt",
    department,
    for: ONLY,
    name: "Prüfungsamt Pharmazie",
    about: "Module des Grundstudiums, Antrag für P1, Atteste. Schreib von deiner Uni-Adresse und mit Matrikelnummer",
    address: HOUSE,
    hours: BY_APPOINTMENT,
    people: [{ name: "Dr. Lucas Matt", phone: "+49 7071 29-74633" }],
    email: "pruefungsamt@pharm.uni-tuebingen.de",
    phone: "+49 7071 29-74633",
    web: `${STUDY}/alternatives-pruefungsverfahren/`,
    source: { url: `${ZPA}/weitere-externe-pruefungsaemter/`, checked: CHECKED },
  },
  {
    id: "pharmazie-staatsexamen-studienfachberatung",
    department,
    for: ONLY,
    name: "Studienfachberatung Pharmazie",
    about: "Studienverlauf, Kurse, Vorsitz des Prüfungsausschusses",
    address: HOUSE,
    room: "Raum B8 A08",
    hours: BY_APPOINTMENT,
    people: [{ name: "Prof. Dr. Frank M. Böckler", phone: "+49 7071 29-74567", room: "Raum B8 A08" }],
    email: "frank.boeckler@uni-tuebingen.de",
    phone: "+49 7071 29-74567",
    web: `${STUDY}/`,
    source: { url: "https://uni-tuebingen.de/studium/beratung-und-info/studienfachberatung/", checked: CHECKED },
  },
  {
    id: "pharmazie-staatsexamen-sekretariat",
    department,
    for: ONLY,
    name: "Leistungsübersicht für P2",
    about: "Sekretariat Pharmazeutische Technologie: schickt deine Nachweise an das Landesprüfungsamt",
    address: HOUSE,
    hours: [{ kind: "walkIn", slots: slots([1, 2, 3], "09:00", "11:00") }],
    people: [{ name: "Ingrid Straub", phone: "+49 7071 29-72462" }],
    email: "sekretariat.pharmtech@uni-tuebingen.de",
    phone: "+49 7071 29-72462",
    web: `${STUDY}/ablauf/`,
    source: { url: `${INSTITUTE}/pharmazeutische-technologie/`, checked: CHECKED },
  },
  {
    id: "pharmazie-staatsexamen-landespruefungsamt",
    department,
    for: ONLY,
    name: "Landesprüfungsamt",
    about: "P2, P3 und Praktisches Jahr: Antrag, Zulassung, Rücktritt, Zeugnis",
    hours: [{ kind: "mail", slots: [] }],
    people: [
      { name: "Birgit Guder", role: "P2 und P3", phone: "+49 711 904-39215" },
      { name: "Rita Marschall", role: "P1 im zentralen Verfahren", phone: "+49 711 904-39215" },
    ],
    email: "birgit.guder@rps.bwl.de",
    phone: "+49 711 904-39215",
    web: `${LPA}/seiten/ansprechpartner/`,
    source: { url: `${LPA}/seiten/ansprechpartner/`, checked: CHECKED },
  },
];

const entry = (suffix: string, name: string, about: string, url: string, holds?: Portal["holds"]): Portal => ({
  id: `pharmazie-staatsexamen-${suffix}`,
  department,
  for: ONLY,
  name,
  about,
  url,
  ...(holds ? { holds } : {}),
  source: { url, checked: CHECKED },
});

export const PHARMAZIE_STATE_EXAM_LINKS: readonly Portal[] = [
  entry("studium", "Ablauf des Studiums", "Semester, Anmeldung in Alma, Formular bei Krankheit", `${STUDY}/ablauf/`),
  entry(
    "stundenplan-ws",
    "Stundenpläne Winter",
    "Der Plan jedes Semesters mit den Kursen in Alma und Moodle",
    `${STUDY}/ablauf/stundenplan-wintersemester/`,
  ),
  entry(
    "stundenplan-ss",
    "Stundenpläne Sommer",
    "Der Plan jedes Semesters mit den Kursen in Alma und Moodle",
    `${STUDY}/ablauf/stundenplan-sommersemester/`,
  ),
  entry(
    "verfahren",
    "Erster Abschnitt (P1)",
    "Prüfungsordnung, Fristen und Noten im alternativen Verfahren",
    `${STUDY}/alternatives-pruefungsverfahren/`,
  ),
  entry(
    "landespruefungsamt",
    "Staatsprüfung beim Land",
    "Termine und Merkblätter für P2, P3, Famulatur und Praktisches Jahr",
    `${LPA}/`,
  ),
  entry(
    "online",
    "Pharmazie Online",
    "Antrag auf Zulassung zu P2 und P3",
    `${LPA}/seiten/pruefungsanmeldung-pharmazie-online/`,
  ),
];

export const PHARMAZIE_STATE_EXAM_PORTALS: readonly Portal[] = [
  entry("moodle", "Moodle", "Skripte und Unterlagen deiner Kurse", "https://moodle.zdv.uni-tuebingen.de/", "documents"),
  entry(
    "moodle-pruefungsamt",
    "Prüfungsamt in Moodle",
    "Antrag und Formulare für P1",
    "https://moodle.zdv.uni-tuebingen.de/course/view.php?id=1231",
  ),
  ...morgenstelleLibPortals(department),
];

export const PHARMAZIE_STATE_EXAM_PLACES: readonly Place[] = [
  {
    id: "pharmazie-staatsexamen-institut",
    department,
    for: ONLY,
    name: "Pharmazeutisches Institut",
    about: "Auf der Morgenstelle 8 (Gebäude B): Praktika, Prüfungsamt, Sekretariate",
    address: HOUSE,
    source: { url: `${INSTITUTE}/`, checked: CHECKED },
  },
];
