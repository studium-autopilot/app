/**
 * Contacts, pages and buildings of three Masters of the Medizinische Fakultät: Population-Based Medicine, Medizinische
 * Strahlenwissenschaften, and Infection Biology and Control, which is taught in Lambaréné, Gabon, and looked after from Tübingen.
 */
import type { Contact, Place, Portal } from "../types";
import { MAPS, slots, tuebingen } from "./helpers";
import { COURSE, MED_FACULTY, READ, SILCHERSTRASSE_5, TEAM, building, page } from "./medicalFaculty";

const PBM = `${MED_FACULTY}/studiengaenge/population-based-medicine`;
const MRS = `${MED_FACULTY}/studiengaenge/medizinische-strahlenwissenschaft-master`;
const IBC = `${MED_FACULTY}/studiengaenge/infection-biology-and-control`;
const PBM_COURSE = `${COURSE}/population-based-medicine-master/`;
const MRS_COURSE = `${COURSE}/medizinische-strahlenwissenschaften-medical-radiation-sciences-master/`;
const IBC_COURSE = `${COURSE}/infection-biology-and-control-master/`;
const COUNCIL = "https://www.fs-medtech.de";
const GEISSWEG_13 = tuebingen("Geissweg 13", "72076");
const TROPICAL_MEDICINE = tuebingen("Wilhelmstraße 27");

/** The faculty's exchange coordination, for the students of each of its programmes. */
const exchange = (department: string, about: string, web: string): Contact => ({
  id: `${department}-auslandsbuero`,
  department,
  name: "Ausland: Erasmus und CIVIS",
  about,
  address: SILCHERSTRASSE_5,
  room: "Raum 5.109",
  hours: [],
  people: [{ name: "Dr. Elena Lebherz", role: "Auslandskoordination" }],
  email: "elena.lebherz@med.uni-tuebingen.de",
  phone: "+49 7071 29-73676",
  web,
  source: { url: web, checked: READ },
});

export const MEDICINE_MASTERS_CONTACTS: readonly Contact[] = [
  {
    id: "population-based-medicine-studienfachberatung",
    department: "population-based-medicine",
    name: "Studiengangskoordination PBM",
    about: "Studienfachberatung, Praktikum und Brief an die Praktikumsstelle",
    address: GEISSWEG_13,
    room: "Raum U08",
    hours: [
      { kind: "phone", slots: slots([1, 2, 3, 4], "09:00", "13:00"), phone: "+49 7071 29-87111" },
      { kind: "appointment", slots: [] },
    ],
    people: [{ name: "Dr. Tanja Seifried-Dübon", role: "Program Coordinator" }],
    email: "pbm.studium@med.uni-tuebingen.de",
    phone: "+49 7071 29-87111",
    web: PBM,
    source: { url: PBM_COURSE, checked: READ },
  },
  {
    id: "population-based-medicine-pruefungsamt",
    department: "population-based-medicine",
    name: "Prüfungsamt Gesundheitswissenschaften",
    about: "Prüfungen, Atteste. Das Praktikum hier genehmigen lassen, spätestens einen Monat vorher",
    address: GEISSWEG_13,
    room: "Raum U05",
    hours: [
      { kind: "phone", slots: slots([1, 2, 3, 4, 5], "09:00", "15:00"), phone: "+49 7071 29-77921" },
      { kind: "appointment", slots: [] },
    ],
    people: [{ name: "Bianca Zondler" }],
    email: "exam.gws@med.uni-tuebingen.de",
    phone: "+49 7071 29-77921",
    web: PBM_COURSE,
    source: { url: PBM_COURSE, checked: READ },
  },
  exchange("population-based-medicine", "Auslandssemester, Bewerbung bis 31. Januar", PBM),
  {
    id: "medizinische-strahlenwissenschaften-studienfachberatung",
    department: "medizinische-strahlenwissenschaften",
    name: "Studiengangskoordination Strahlenwissenschaften",
    about: "Studienfachberatung, Profilbereich und Wahlmodule",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.109",
    hours: [],
    people: [{ name: "Dr. Ursula Mittnacht", role: "Studiengangskoordination" }],
    email: "ursula.mittnacht@med.uni-tuebingen.de",
    phone: "+49 7071 29-77670",
    web: MRS,
    source: TEAM,
  },
  {
    id: "medizinische-strahlenwissenschaften-pruefungsamt",
    department: "medizinische-strahlenwissenschaften",
    name: "Prüfungsamt Strahlenwissenschaften",
    about: "Prüfungen, Atteste, Abschlussarbeiten",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.107",
    hours: [
      { kind: "office", slots: [...slots([1, 2], "14:00", "16:00"), ...slots([4], "09:00", "11:00")] },
      { kind: "appointment", slots: [] },
    ],
    people: [{ name: "Ulricke King" }],
    email: "exam.medtech@med.uni-tuebingen.de",
    phone: "+49 7071 29-77542",
    web: TEAM.url,
    source: TEAM,
  },
  exchange(
    "medizinische-strahlenwissenschaften",
    "Austausch. Plätze für KI-Projekt und Masterarbeit suchst du selbst, 6 bis 8 Monate vorher",
    MRS,
  ),
  {
    id: "medizinische-strahlenwissenschaften-fachschaft",
    department: "medizinische-strahlenwissenschaften",
    name: "Fachschaft Medizintechnik (IFS)",
    about: "Vertritt auch die Strahlenwissenschaften. Treffen in der Vorlesungszeit",
    address: SILCHERSTRASSE_5,
    room: "Lerninsel",
    hours: [{ kind: "meeting", slots: slots([2], "19:30") }],
    email: "info@fs-medtech.de",
    web: COUNCIL,
    source: { url: COUNCIL, checked: READ },
  },
  {
    id: "infection-biology-and-control-studienfachberatung",
    department: "infection-biology-and-control",
    name: "Studiengangskoordination IBC",
    about: "Studienfachberatung, von Tübingen aus: Gespräche online nach Anmeldung",
    address: TROPICAL_MEDICINE,
    room: "Institut für Tropenmedizin",
    hours: [{ kind: "appointment", slots: [], online: true }],
    people: [{ name: "Theresa Kahl", role: "Program Coordinator" }],
    email: "theresa.kahl@med.uni-tuebingen.de",
    phone: "+49 7071 29-73602",
    web: IBC,
    source: { url: IBC_COURSE, checked: READ },
  },
  {
    id: "infection-biology-and-control-pruefungsamt",
    department: "infection-biology-and-control",
    name: "Prüfungsamt IBC",
    about: "Prüfungen und Atteste, bei derselben Person wie die Koordination",
    address: TROPICAL_MEDICINE,
    room: "Institut für Tropenmedizin",
    hours: [{ kind: "appointment", slots: [], online: true }],
    people: [{ name: "Theresa Kahl", role: "Examination Office" }],
    email: "theresa.kahl@med.uni-tuebingen.de",
    phone: "+49 7071 29-73602",
    web: IBC_COURSE,
    source: { url: IBC_COURSE, checked: READ },
  },
];

export const MEDICINE_MASTERS_LINKS: readonly Portal[] = [
  page(
    "population-based-medicine",
    "studium",
    "M.Sc. Population-Based Medicine",
    "Aufbau, Praktikum, Ausland, Meldungen (auf Englisch)",
    PBM,
  ),
  page(
    "population-based-medicine",
    "ordnungen",
    "Ordnung und Modulhandbuch",
    "Im Verzeichnis der Studiengänge",
    PBM_COURSE,
  ),
  page(
    "medizinische-strahlenwissenschaften",
    "studium",
    "M.Sc. Medizinische Strahlenwissenschaften",
    "Aufbau, Profilbereiche, Ausland",
    MRS,
  ),
  page("medizinische-strahlenwissenschaften", "aktuelles", "Aktuelles", "Meldungen aus dem Studiengang", `${MRS}/news`),
  page(
    "medizinische-strahlenwissenschaften",
    "ordnungen",
    "Ordnung und Modulhandbuch",
    "Im Verzeichnis der Studiengänge",
    MRS_COURSE,
  ),
  page(
    "infection-biology-and-control",
    "studium",
    "M.Sc. Infection Biology and Control",
    "Aufbau und Förderung (auf Englisch)",
    IBC,
  ),
  page("infection-biology-and-control", "aktuelles", "Aktuelles", "Meldungen aus dem Studiengang", `${IBC}/news`),
  page(
    "infection-biology-and-control",
    "ordnungen",
    "Ordnung und Modulhandbuch",
    "Im Verzeichnis der Studiengänge",
    IBC_COURSE,
  ),
];

export const MEDICINE_MASTERS_PLACES: readonly Place[] = [
  // The university's map has no page for the house; the faculty's team page gives it as the office's address.
  building(
    "population-based-medicine",
    "geissweg-13",
    "Geissweg 13",
    "Studiengangskoordination und Prüfungsamt, Räume U05 und U08",
    GEISSWEG_13,
    TEAM.url,
  ),
  building(
    "medizinische-strahlenwissenschaften",
    "silcherstrasse-5",
    "Silcherstraße 5",
    "Koordination und Prüfungsamt, Räume 5.107 und 5.109, Lerninsel der Fachschaft",
    SILCHERSTRASSE_5,
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/silcherstrasse-5/`,
  ),
  building(
    "medizinische-strahlenwissenschaften",
    "strahlentherapie",
    "Universitätsklinikum: Strahlentherapie",
    "Ausbildungsort für die MPE-Sachkunde, auch Nuklearmedizin und Strahlenschutz",
    tuebingen("Hoppe-Seyler-Straße 3", "72076"),
    MRS,
  ),
  building(
    "medizinische-strahlenwissenschaften",
    "marienhospital",
    "Marienhospital Stuttgart",
    "Ausbildungsort für die MPE-Sachkunde",
    { street: "Böheimstraße 37", postcode: "70199", city: "Stuttgart" },
    MRS,
  ),
  building(
    "medizinische-strahlenwissenschaften",
    "katharinenhospital",
    "Klinikum Stuttgart: Katharinenhospital",
    "Ausbildungsort für die MPE-Sachkunde",
    { street: "Kriegsbergstraße 60", postcode: "70174", city: "Stuttgart" },
    MRS,
  ),
  building(
    "infection-biology-and-control",
    "wilhelmstrasse-27",
    "Wilhelmstraße 27",
    "Institut für Tropenmedizin: Koordination in Tübingen",
    TROPICAL_MEDICINE,
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/wilhelmstrasse-27/`,
  ),
];

export const MEDICINE_MASTERS_PORTALS: readonly Portal[] = [
  {
    ...page(
      "infection-biology-and-control",
      "campus",
      "Lambaréné (CERMEL)",
      "Hier studierst du. Stundenplan, Räume und Mensa dort hat die App nicht",
      IBC,
    ),
    at: "Lambaréné",
    holds: "timetable",
  },
];
