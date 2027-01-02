/**
 * Whom and what a student of the B.Sc. Medizintechnik looks for. Tübingen and Stuttgart run it together: one Prüfungsamt in
 * Tübingen for all exams, a coordination at each university, and Stuttgart's C@MPUS and ILIAS for its half of the courses.
 */
import type { Contact, Place, Portal } from "../types";
import { slots, tuebingen } from "./helpers";

const CHECKED = "2027-01-02";
const STUDENT = "https://www.student.uni-stuttgart.de/studiengang/Medizintechnik-B.Sc-00002./";
const page = (name: string) => `${STUDENT}?page=${name}`;
const source = (url: string) => ({ url, checked: CHECKED });
const department = "medizintechnik";
const SILCHER = tuebingen("Silcherstraße 5", "72076");
const STUTTGART = { name: "Universität Stuttgart" };

export const MEDIZINTECHNIK_CONTACTS: readonly Contact[] = [
  {
    id: "medizintechnik-studienfachberatung",
    department,
    name: "Studiengangskoordination Tübingen",
    about: "Studienplanung, Anerkennung, Ausland über Tübingen",
    address: SILCHER,
    room: "Ebene 5, Raum 110",
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Dr. Daniela Mailänder-Sánchez" }],
    email: "daniela.mailaender-sanchez@med.uni-tuebingen.de",
    phone: "+49 7071 29-73679",
    web: page("kontakt"),
    source: source(page("kontakt")),
  },
  {
    id: "medizintechnik-stuttgart",
    department,
    name: "Studiengangskoordination Stuttgart",
    about: "Beratung in Stuttgart, Anerkennung, Ausland über Stuttgart",
    hours: [],
    people: [{ name: "Katharina Bosse-Mettler" }],
    phone: "+49 711 685-82368",
    web: "https://www.bmt.uni-stuttgart.de/team/Bosse-Mettler/",
    source: source(page("kontakt")),
  },
  {
    id: "medizintechnik-pruefungsamt",
    department,
    name: "Prüfungsamt Medizintechnik",
    about: "Alle Prüfungen, auch die aus Stuttgart: Anmeldung, Rücktritt, Attest, Bachelorarbeit",
    address: SILCHER,
    room: "Alte HNO, Raum 110 (Post: Geissweg 5/1)",
    hours: [
      { kind: "office", slots: [...slots([1, 2], "14:00", "16:00"), ...slots([4], "09:00", "11:00")] },
      { kind: "appointment", slots: [] },
    ],
    people: [{ name: "Ulricke King" }],
    email: "ulricke.king@med.uni-tuebingen.de",
    phone: "+49 7071 29-77542",
    web: page("pruefungen"),
    source: source(page("pruefungen")),
  },
  {
    id: "medizintechnik-fachschaft",
    department,
    name: "Fachschaft Medizintechnik",
    about: "Ersti-Programm, Altklausuren, Forum",
    hours: [{ kind: "meeting", slots: slots([2], "19:30"), room: "Lerninsel" }],
    email: "info@fs-medtech.de",
    web: "https://fs-medtech.de/",
    source: source("https://fs-medtech.de/"),
  },
];

const link = (suffix: string, name: string, about: string, url: string): Portal => ({
  id: `medizintechnik-${suffix}`,
  department,
  name,
  about,
  url,
  source: source(url),
});

export const MEDIZINTECHNIK_LINKS: readonly Portal[] = [
  link("studium", "Studienaufbau", "Stundenpläne der Semester 1 bis 4, Modulhandbuch", page("studienaufbau")),
  link(
    "pruefungstermine",
    "Prüfungsauflistung",
    "Ort und Zeit aller Prüfungen, Formulare, Ordnungen",
    page("pruefungen"),
  ),
  link("ausland", "Ausland", "Partneruniversitäten und Anerkennung", page("ausland")),
];

export const MEDIZINTECHNIK_PORTALS: readonly Portal[] = [
  {
    ...link("campus", "C@MPUS", "Kurse, Zeiten und Räume in Stuttgart", "https://campus.uni-stuttgart.de/"),
    holds: "timetable",
    partner: STUTTGART,
  },
  {
    ...link("ilias", "ILIAS Stuttgart", "Unterlagen der Stuttgarter Kurse", "https://ilias3.uni-stuttgart.de/"),
    holds: "documents",
    partner: STUTTGART,
  },
  link("mail", "Mail Stuttgart", "Dein zweites Postfach", "https://mail.uni-stuttgart.de/"),
];

export const MEDIZINTECHNIK_PLACES: readonly Place[] = [
  {
    id: "medizintechnik-silcherstrasse",
    department,
    name: "Silcherstraße 5",
    about: "Studiengangskoordination und Prüfungsamt Medizintechnik",
    address: SILCHER,
    source: source(page("kontakt")),
  },
];
