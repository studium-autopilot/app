/**
 * Contacts, pages and the building of the Graduate Training Centre of Neuroscience, which runs the Masters Cellular and Molecular
 * Neuroscience, Computational Neuroscience and Neural and Behavioural Sciences with an office and an examinations office of its own.
 */
import type { Contact, OfficeHours, Place, Portal } from "../types";
import { MAPS, slots, tuebingen } from "./helpers";
import { READ, building, page } from "./medicalFaculty";

const GTC = "https://www.neuroschool-tuebingen.de";
const OFFICE = { url: `${GTC}/about-gtc/people/management-program-coordination/`, checked: READ };
const COUNCIL = "https://fsneuro.github.io/fsneuro/";
const SCHOOL = tuebingen("Otfried-Müller-Straße 25", "72076");
const ROOM = "Gebäude 568, Ebene 3, Raum 535";
const HOURS: readonly OfficeHours[] = [{ kind: "appointment", slots: slots([1, 2, 4], "08:30", "14:00") }];

export const NEUROWISSENSCHAFTEN_CONTACTS: readonly Contact[] = [
  {
    id: "neurowissenschaften-studienfachberatung",
    department: "neurowissenschaften",
    name: "Studienberatung der Neuro-Master",
    about: "Coordinator Master Programs: Kurse, Laborrotationen, Studienverlauf",
    address: SCHOOL,
    room: ROOM,
    hours: HOURS,
    people: [
      {
        name: "Dr. Katja Thieltges",
        role: "Coordinator Master Programs",
        email: "katja.thieltges@uni-tuebingen.de",
        phone: "+49 7071 29-89182",
      },
      {
        name: "PD Dr. Marc Himmelbach",
        role: "Leitung und Studiendekanat",
        email: "marc.himmelbach@uni-tuebingen.de",
        phone: "+49 7071 29-81943",
        room: "Otfried-Müller-Straße 27, Ebene 2, Raum 308",
      },
    ],
    email: "neuro.office@uni-tuebingen.de",
    phone: "+49 7071 29-89182",
    web: OFFICE.url,
    source: OFFICE,
  },
  {
    id: "neurowissenschaften-pruefungsamt",
    department: "neurowissenschaften",
    name: "Prüfungsamt der Neuro-Master",
    about: "Examinations Office: Prüfungen, Atteste, Anmeldung von Rotationen und Master's Thesis",
    address: SCHOOL,
    room: ROOM,
    hours: HOURS,
    people: [{ name: "Dr. Katja Thieltges", phone: "+49 7071 29-89182" }],
    email: "pruefungsamt@neuroschool.uni-tuebingen.de",
    phone: "+49 7071 29-89182",
    web: OFFICE.url,
    source: OFFICE,
  },
  {
    id: "neurowissenschaften-fachschaft",
    department: "neurowissenschaften",
    name: "Student Council of Neuroscience",
    about: "Fachschaft der drei Master: Tutorien, Newbie Retreat. Treffen meist montags, Termine im Kalender der Seite",
    // The DZNE's own number; the footer of the council's pages prints that of the Hertie-Institut next door.
    address: tuebingen("Otfried-Müller-Straße 23", "72076"),
    room: "Common Room im DZNE-Gebäude, Ebene −1",
    hours: [{ kind: "meeting", slots: slots([1], "18:30") }],
    email: "fachschaft@fs-neuro.de",
    web: COUNCIL,
    source: { url: COUNCIL, checked: READ },
  },
];

const programme = (suffix: string, name: string, path: string) =>
  page(
    "neurowissenschaften",
    suffix,
    name,
    "Kursplan, wichtige Termine, Prüfungsplan, Formulare und Handbuch",
    `${GTC}/master/${path}/courses-regulations-downloads/`,
  );

export const NEUROWISSENSCHAFTEN_LINKS: readonly Portal[] = [
  programme("cellular-downloads", "Cellular and Molecular Neuroscience", "cellular-and-molecular-neuroscience"),
  programme("computational-downloads", "Computational Neuroscience", "computational-neuroscience"),
  programme("neural-downloads", "Neural and Behavioural Sciences", "neural-and-behavioral-sciences"),
  page(
    "neurowissenschaften",
    "rotation-studium",
    "Rotationen und Masterarbeiten",
    "Ausgeschriebene Plätze in den Laboren",
    `${GTC}/news/rotation-thesis/`,
  ),
  page(
    "neurowissenschaften",
    "bibliothek",
    "GTC Library",
    "Bücher zu den Kursen, im DZNE-Gebäude, Ebene −1",
    `${COUNCIL}lib.html`,
  ),
  page("neurowissenschaften", "aktuelles", "Aktuelles", "Meldungen und Veranstaltungen der Schule", `${GTC}/news/`),
];

export const NEUROWISSENSCHAFTEN_PLACES: readonly Place[] = [
  building(
    "neurowissenschaften",
    "otfried-mueller-strasse-25",
    "Graduate Training Centre of Neuroscience",
    "Studienberatung und Prüfungsamt, Gebäude 568, Ebene 3",
    SCHOOL,
    `${MAPS}/karte-a-morgenstelle/otfried-mueller-strasse-25/`,
  ),
];
