/**
 * Contacts for Fachbereich Neuphilologie (part 1): Germanistik and Romanistik.
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const DS = `${PHIL}/neuphilologie/deutsches-seminar`;
const ROM = `${PHIL}/neuphilologie/romanisches-seminar`;

export const PHIL_NEUPHIL_CONTACTS: readonly Contact[] = [
  // ── Germanistik ────────────────────────────────────────────────────────────
  {
    id: "germanistik-studienfachberatung",
    department: "germanistik",
    name: "Studienfachberatung Deutsches Seminar",
    about: "Beratung für B.A. Germanistik, Internationale Literaturen, Lehramt Deutsch und M.A.",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      {
        kind: "office",
        programmes: ["ma-internationale-literaturen"],
        audience: "master",
        slots: slots([4], "11:00", "12:00"),
        room: "Raum 318",
        who: "Dr. Max Roehl",
      },
      {
        kind: "appointment",
        programmes: ["ma-germanistische-linguistik"],
        audience: "master",
        slots: slots([4], "09:30", "10:30"),
        room: "Raum 416",
        who: "PD Dr. Maria Averintseva-Klisch",
        online: true,
        email: "maria.averintseva@uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "PD Dr. Ulrich Barton",
        role: "B.A. Germanistik",
        email: "ba-beratung@ds.uni-tuebingen.de",
        for: ["bachelor", "minor"],
      },
      {
        name: "Dr. Max Roehl",
        role: "B.A. Internationale Literaturen",
        email: "max.roehl@uni-tuebingen.de",
        phone: "+49 7071 29-78427",
        room: "Raum 318",
        for: ["bachelor", "minor"],
      },
      { name: "Prof. Dr. Irene Rapp", role: "B.Ed. Deutsch", for: ["teaching"] },
      { name: "Dr. Stefan Knödler", role: "M.Ed. Deutsch", for: ["teaching"] },
      {
        name: "Prof. Dr. Sandra Linden & Cornelius Mülke",
        role: "M.A. Deutsche Literatur",
        email: "literaturmaster@ds.uni-tuebingen.de",
        programmes: ["ma-deutsche-literatur"],
      },
      {
        name: "Dr. Max Roehl",
        role: "M.A. Internationale Literaturen",
        email: "max.roehl@uni-tuebingen.de",
        phone: "+49 7071 29-78427",
        room: "Raum 318",
        programmes: ["ma-internationale-literaturen"],
      },
      {
        name: "PD Dr. Maria Averintseva-Klisch",
        role: "M.A. Germanistische Linguistik",
        email: "maria.averintseva@uni-tuebingen.de",
        phone: "+49 7071 29-73257",
        room: "Raum 416",
        programmes: ["ma-germanistische-linguistik"],
      },
      {
        name: "Studentische Beratung",
        role: "M.A. Germanistische Linguistik",
        email: "linguistikmaster@ds.uni-tuebingen.de",
        programmes: ["ma-germanistische-linguistik"],
      },
    ],
    web: `${DS}/studiengaenge/studienberatung/`,
    source: { url: `${DS}/studiengaenge/studienberatung/`, checked: CHECKED },
  },
  philPruefungsamt("germanistik", [
    {
      name: "Dr. Eckhard Sauer",
      role: "B.A. & M.A. Germanistik",
      phone: "+49 7071 29-74343",
      room: "Raum 1.23",
      for: ["bachelor", "minor", "master"],
    },
    { name: "Höbel", role: "Lehramt Deutsch", phone: "+49 7071 29-72911", room: "Raum 1.19", for: ["teaching"] },
  ]),
  {
    id: "germanistik-fachschaft",
    department: "germanistik",
    name: "Fachschaft Germanistik",
    about: "Studentische Vertretung für Germanistik und Lehramt Deutsch",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [{ kind: "meeting", slots: slots([3], "20:15"), room: "Fachschaftsräume hinter der Liegewiese" }],
    email: "fachschaft.germanistik@ds.uni-tuebingen.de",
    web: "https://fachschaftgermanistiktue.wordpress.com/",
    source: { url: `${DS}/studiengaenge/fachschaft-germanistik/`, checked: CHECKED },
  },
  {
    id: "germanistik-auslandsbuero",
    department: "germanistik",
    name: "Erasmus-Koordination Deutsches Seminar",
    about: "Fragen zum Erasmus-Austausch am Deutschen Seminar",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 515",
    hours: [],
    people: [
      {
        name: "PD Dr. Christoph Kleinschmidt",
        role: "Erasmus-Koordination",
        email: "christoph.kleinschmidt@uni-tuebingen.de",
        phone: "+49 7071 29-74331",
        room: "Raum 515",
      },
    ],
    email: "christoph.kleinschmidt@uni-tuebingen.de",
    phone: "+49 7071 29-74331",
    web: `${DS}/international/erasmus/`,
    source: { url: `${DS}/international/erasmus/`, checked: CHECKED },
  },

  // ── Romanistik ─────────────────────────────────────────────────────────────
  {
    id: "romanistik-studienfachberatung",
    department: "romanistik",
    name: "Studienfachberatung Romanistik",
    about: "Studienberatung, Praxisstudien und Anerkennungen (B.Ed./M.Ed.)",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      { kind: "office", slots: slots([4], "15:00", "16:00"), room: "Raum 328", who: "Dr. Susanne Gramatzki (M.Ed.)" },
    ],
    people: [
      {
        name: "Apl. Prof. Dr. Rembert Eufe",
        role: "B.Ed. Romanistik",
        email: "rembert.eufe@uni-tuebingen.de",
        phone: "+49 7071 29-78480",
        room: "Raum 434",
      },
      {
        name: "Dr. Susanne Gramatzki",
        role: "M.Ed. & Praxisstudien",
        email: "susanne.gramatzki@uni-tuebingen.de",
        phone: "+49 7071 29-75754",
        room: "Raum 328",
      },
    ],
    web: `${ROM}/studium/studienberatung/`,
    source: { url: `${ROM}/studium/studienberatung/`, checked: CHECKED },
  },
  philPruefungsamt("romanistik", [
    { name: "Nguyen", role: "Romanisches Seminar", phone: "+49 7071 29-77085", room: "Raum 1.31" },
  ]),
  {
    id: "romanistik-fachschaft",
    department: "romanistik",
    name: "Fachschaft Romanistik",
    about: "Studentische Vertretung am Romanischen Seminar",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 139",
    hours: [{ kind: "meeting", slots: slots([2], "10:30"), room: "Raum 139" }],
    email: "fachschaft@romanistik.uni-tuebingen.de",
    web: `${ROM}/studium/fachschaft/`,
    source: { url: `${ROM}/studium/fachschaft/`, checked: CHECKED },
  },
  {
    id: "romanistik-auslandsbuero",
    department: "romanistik",
    name: "Auslandsstudium & Erasmus Romanistik",
    about: "Erasmus+ und Auslandssemester nach Sprachen (Bewerbung über ILIAS)",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    email: "romanistik@uni-tuebingen.de",
    web: `${ROM}/studium/studium-im-ausland/`,
    source: { url: `${ROM}/studium/studium-im-ausland/`, checked: CHECKED },
  },
];
