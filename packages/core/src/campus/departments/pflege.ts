/**
 * Whom and what a student of the B.Sc. Pflege looks for. Tübingen and the Hochschule Esslingen run it together and students are
 * enrolled at both. No public page says which courses or files are in Esslingen's systems, so the app says it may miss some.
 */
import type { Contact, Place, Portal } from "../types";
import { slots, tuebingen } from "./helpers";

const CHECKED = "2027-01-02";
const COURSE =
  "https://uni-tuebingen.de/studium/studienangebot/verzeichnis-der-studiengaenge/detail/course/pflege-bachelor-mono/";
const HOSPITAL = "https://www.medizin.uni-tuebingen.de/de/pflegestudiengang";
const ESSLINGEN = "https://www.hs-esslingen.de/pflege-bachelor-und-berufszulassung";
const source = (url: string) => ({ url, checked: CHECKED });
const department = "pflege";
const OFFICE = tuebingen("Geissweg 13", "72076");

export const PFLEGE_CONTACTS: readonly Contact[] = [
  {
    id: "pflege-studienfachberatung",
    department,
    name: "Studiengangskoordination Pflege",
    about: "Studienplanung, Praxiseinsätze, Auslandsaufenthalt (ein bis eineinhalb Jahre vorher)",
    address: OFFICE,
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Eva-Maria Burk" }],
    email: "pflege.studium@med.uni-tuebingen.de",
    phone: "+49 7071 29-87119",
    web: COURSE,
    source: source(COURSE),
  },
  {
    id: "pflege-pruefungsamt",
    department,
    name: "Prüfungsamt Gesundheitswissenschaften",
    about: "Prüfungen, Attest, Bachelorarbeit, Antrag auf die staatliche Prüfung",
    address: OFFICE,
    room: "Raum U05",
    hours: [{ kind: "office", slots: slots([1, 2, 3, 4, 5], "09:00", "15:00") }],
    people: [{ name: "Bianca Zondler" }],
    email: "exam.gws@med.uni-tuebingen.de",
    phone: "+49 7071 29-77921",
    web: COURSE,
    source: source(COURSE),
  },
  {
    id: "pflege-esslingen",
    department,
    name: "Pflege an der Hochschule Esslingen",
    about: "Kurse und Zugänge in Esslingen",
    address: { street: "Flandernstraße 101", postcode: "73732", city: "Esslingen" },
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Sandra Layh", phone: "+49 711 397-4725" }],
    email: "pflege-studieren-info@hs-esslingen.de",
    web: ESSLINGEN,
    source: source(ESSLINGEN),
  },
  {
    id: "pflege-fachschaft",
    department,
    name: "Fachschaft Pflege",
    about: "Austausch, Vertretung in den Gremien; Nachrichten auf Instagram (fachschaft.pflege.tuebingen)",
    hours: [],
    web: ESSLINGEN,
    source: source(ESSLINGEN),
  },
];

const link = (suffix: string, name: string, about: string, url: string): Portal => ({
  id: `pflege-${suffix}`,
  department,
  name,
  about,
  url,
  source: source(url),
});

export const PFLEGE_LINKS: readonly Portal[] = [
  link("studium", "Studiengang Pflege", "Ordnungen, Modulhandbuch, Ansprechpersonen", COURSE),
  link("klinikum", "Pflegestudium am Klinikum", "Praxiseinsätze und Ansprechpersonen", HOSPITAL),
];

export const PFLEGE_PORTALS: readonly Portal[] = [
  {
    ...link("hochschule", "Hochschule Esslingen", "Der Studiengang in Esslingen", ESSLINGEN),
    holds: "timetable",
    partner: { name: "Hochschule Esslingen", also: "Praxiseinsätze", unsure: true },
  },
];

export const PFLEGE_PLACES: readonly Place[] = [
  {
    id: "pflege-geissweg",
    department,
    name: "Geissweg 13",
    about: "Studiengangskoordination Pflege und Prüfungsamt Gesundheitswissenschaften",
    address: OFFICE,
    source: source(COURSE),
  },
  {
    id: "pflege-flandernstrasse",
    department,
    name: "Campus Flandernstraße",
    about: "Kurse in Esslingen",
    address: { street: "Flandernstraße 101", postcode: "73732", city: "Esslingen" },
    source: source(ESSLINGEN),
  },
];
