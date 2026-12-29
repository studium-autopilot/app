/**
 * Contacts for the departments whose students in the app are all Lehramt students: Philologisches Seminar (Latein),
 * Katholisch-Theologische Fakultät and Zentrum für Islamische Theologie, and Informatik's own advisers for Lehramt.
 */
import type { Contact } from "../types";
import { MNF, PHIL, ZPA, ZPA_COUNTER_HOURS, ZPA_WISO, philPruefungsamt, slots, tuebingen } from "./helpers";

const CHECKED = "2026-12-29";
const KLASSPHIL = `${PHIL}/altertums-und-kunstwissenschaften/philologisches-seminar`;
const KATHTHEOL = "https://uni-tuebingen.de/fakultaeten/katholisch-theologische-fakultaet";
const ZITH = "https://uni-tuebingen.de/fakultaeten/zentrum-fuer-islamische-theologie";
const INF_LEHRAMT = `${MNF}/informatik/studium/studierende/lehre-studienorganisation/studiengaenge/informatik-lehramt/`;
/** The programmes' families: NwT belongs to the Fachbereich Physik, whose other students have advisers of their own. */
const NWT = ["bed-nwt", "med-nwt"];
const NWT_PAGE = `${MNF}/physik/studium/studiengaenge/bed-naturwissenschaft-und-technik-lehramt-gymnasium/`;

const source = (url: string) => ({ url, checked: CHECKED });

/** The ZPA's one office for both theologies' Lehramt. */
const theologyPruefungsamt = (department: string): Contact => ({
  id: `${department}-pruefungsamt`,
  department,
  name: "Prüfungsamt Theologien (ZPA)",
  about: "Prüfungsanmeldung, Verbuchung, Abschlussarbeiten, Zeugnisse",
  address: tuebingen("Wilhelmstraße 19"),
  hours: ZPA_COUNTER_HOURS,
  people: [
    {
      name: "Joel Kullen",
      role: "Theologien (B.Ed., M.Ed.)",
      email: "pa-theologien@uni-tuebingen.de",
      phone: "+49 7071 29-77936",
      room: "Raum 1.27",
    },
  ],
  email: "pa-theologien@uni-tuebingen.de",
  phone: "+49 7071 29-77936",
  web: `${ZPA_WISO}/theologien/`,
  source: source(`${ZPA_WISO}/theologien/`),
});

export const LEHRAMT_CONTACTS: readonly Contact[] = [
  // ── Informatik (Lehramt) ───────────────────────────────────────────────────
  {
    id: "informatik-lehramt-studienfachberatung",
    department: "informatik",
    for: ["teaching"],
    name: "Studienberatung Lehramt Informatik",
    about: "Studienverlauf, Prüfungsordnung, Anerkennung, Übergang in den M.Ed.; online oder vor Ort",
    address: tuebingen("Sand 14", "72076"),
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Prof. Dr. Maria Knobelsdorf",
        role: "Studienfachberatung Lehramt",
        email: "lehramt@inf.uni-tuebingen.de",
      },
      { name: "Alica-Joan Luippold", role: "Studentische Beratung Lehramt", email: "lehramt@inf.uni-tuebingen.de" },
    ],
    email: "lehramt@inf.uni-tuebingen.de",
    web: INF_LEHRAMT,
    source: source(INF_LEHRAMT),
  },

  // ── NwT, at the Fachbereich Physik ─────────────────────────────────────────
  {
    id: "physik-nwt-studienfachberatung",
    department: "physik",
    programmes: NWT,
    name: "Studienfachberatung NwT",
    about: "Fragen zum Studiengang, Anerkennung (B.Ed./M.Ed.)",
    address: tuebingen("Auf der Morgenstelle 14", "72076"),
    room: "Raum D7 P16",
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "PD Dr. Johannes Bleibel",
        role: "Studiendekan NwT",
        email: "johannes.bleibel@uni-tuebingen.de",
        phone: "+49 7071 29-76362",
        room: "Raum D7 P16",
      },
    ],
    email: "johannes.bleibel@uni-tuebingen.de",
    phone: "+49 7071 29-76362",
    web: NWT_PAGE,
    source: source(NWT_PAGE),
  },
  {
    id: "physik-nwt-fachschaft",
    department: "physik",
    programmes: NWT,
    name: "Fachschaft NwT",
    about: "Ersti-Buddys, Stundenplan bei Überschneidungen, Lernhilfen auf ILIAS",
    address: tuebingen("Auf der Morgenstelle 14", "72076"),
    hours: [],
    email: "fs-nwt@mnf.uni-tuebingen.de",
    web: NWT_PAGE,
    source: source(NWT_PAGE),
  },

  // ── Klassische Philologie (Latein) ─────────────────────────────────────────
  {
    id: "klassische-philologie-studienfachberatung",
    department: "klassische-philologie",
    name: "Studienfachberatung Latein",
    about: "Studienorganisation Latein (B.Ed./M.Ed.)",
    address: tuebingen("Wilhelmstraße 36"),
    room: "EG, Zimmer 21",
    hours: [{ kind: "office", slots: slots([1], "15:00", "16:00") }],
    people: [
      {
        name: "Nora Steigerwald",
        role: "Studienberatung Latein",
        email: "studienberatung@philologie.uni-tuebingen.de",
        phone: "+49 7071 29-72350",
        room: "Zimmer 21",
      },
    ],
    email: "studienberatung@philologie.uni-tuebingen.de",
    phone: "+49 7071 29-72350",
    web: `${KLASSPHIL}/studium/fachstudienberatung/`,
    source: source(`${KLASSPHIL}/studium/fachstudienberatung/`),
  },
  {
    id: "klassische-philologie-graecum",
    department: "klassische-philologie",
    name: "Beratung Graecum",
    about: "Kurse Graecum I und II, Anmeldung zur Prüfung",
    address: tuebingen("Wilhelmstraße 36"),
    room: "EG, Zimmer 19",
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Jan Ebell", email: "jan.ebell@uni-tuebingen.de", phone: "+49 7071 29-73239", room: "Zimmer 19" }],
    email: "jan.ebell@uni-tuebingen.de",
    phone: "+49 7071 29-73239",
    web: `${KLASSPHIL}/studium/graecum/`,
    source: source(`${KLASSPHIL}/studium/fachstudienberatung/`),
  },
  {
    ...philPruefungsamt("klassische-philologie", [
      { name: "Lisa-Marie van Wiele", role: "Latein", phone: "+49 7071 29-72573", room: "Raum 1.25" },
    ]),
    source: source(`${ZPA}/kontakt/`),
  },
  {
    id: "klassische-philologie-fachschaft",
    department: "klassische-philologie",
    name: "Fachschaft Latein und Griechisch",
    about: "Studentische Vertretung am Philologischen Seminar",
    address: tuebingen("Wilhelmstraße 36"),
    hours: [],
    email: "fachschaft@philologie.uni-tuebingen.de",
    web: `${KLASSPHIL}/institut/fachschaft/`,
    source: source(`${KLASSPHIL}/institut/fachschaft/aktuelles/`),
  },
  {
    id: "klassische-philologie-auslandsbuero",
    department: "klassische-philologie",
    name: "Erasmus Klassische Philologie",
    about: "Auslandsstudium; etwa anderthalb Jahre vorher melden",
    address: tuebingen("Wilhelmstraße 36"),
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Jan Ebell",
        role: "Bologna, Durham, Ioannina, Madrid, Paris, Pisa, Salerno, St Andrews, Thessaloniki",
        email: "jan.ebell@philologie.uni-tuebingen.de",
      },
      { name: "Dr. Andreas Abele", role: "Alle anderen Partnerinstitute", email: "andreas.abele@uni-tuebingen.de" },
    ],
    web: `${KLASSPHIL}/international/`,
    source: source(`${KLASSPHIL}/international/`),
  },

  // ── Katholische Theologie ──────────────────────────────────────────────────
  {
    id: "kaththeol-studienfachberatung",
    department: "kaththeol",
    name: "Studienfachberatung (Studiendekanat)",
    about: "Studienplanung, Anrechnung, Sondergenehmigungen; Anmeldung per E-Mail",
    address: tuebingen("Liebermeisterstraße 16", "72076"),
    room: "1. OG, Zimmer 308",
    hours: [{ kind: "appointment", slots: slots([4], "10:00", "11:00") }],
    people: [
      {
        name: "Christian Gers-Uphaus",
        role: "Studienfachberatung",
        email: "studienberatung@kath-theologie.uni-tuebingen.de",
        phone: "+49 7071 29-77482",
        room: "1. OG, Zimmer 308",
      },
      {
        name: "Prof. Dr. Michael Schüßler",
        role: "Studiendekan",
        email: "studiendekan@kath-theologie.uni-tuebingen.de",
        room: "Liebermeisterstraße 12, Zimmer 116",
      },
    ],
    email: "studienberatung@kath-theologie.uni-tuebingen.de",
    phone: "+49 7071 29-77482",
    web: `${KATHTHEOL}/studium/ansprechpartnerinnen/`,
    source: source(`${KATHTHEOL}/studium/ansprechpartnerinnen/`),
  },
  {
    id: "kaththeol-pruefungsorganisation",
    department: "kaththeol",
    name: "Prüfungsorganisation Kath. Theologie",
    about: "Prüfungstermine, Abgabe von Hausarbeiten, Anmeldung zur Abschlussprüfung (LMS 4)",
    address: tuebingen("Liebermeisterstraße 16", "72076"),
    room: "Zimmer 307",
    hours: [{ kind: "office", slots: slots([4], "14:00", "15:00") }],
    people: [
      {
        name: "Dr. Stefanie Gulde-Karmann",
        role: "Dekanatsassistenz",
        email: "stefanie-ulrike.gulde-karmann@uni-tuebingen.de",
        phone: "+49 7071 29-72861",
        room: "Zimmer 307",
      },
    ],
    email: "stefanie-ulrike.gulde-karmann@uni-tuebingen.de",
    phone: "+49 7071 29-72861",
    web: `${KATHTHEOL}/studium/pruefungen/pruefungsorganisation/`,
    source: source(`${KATHTHEOL}/studium/pruefungen/pruefungsorganisation/`),
  },
  theologyPruefungsamt("kaththeol"),
  {
    id: "kaththeol-fachschaft",
    department: "kaththeol",
    name: "Fachschaft Katholische Theologie (FAKT.)",
    about: "Mailverteiler, Skripte auf ILIAS, Lateintutorium",
    address: tuebingen("Liebermeisterstraße 12", "72076"),
    hours: [],
    email: "katholische-fachschaft@uni-tuebingen.de",
    web: `${KATHTHEOL}/fachschaft/`,
    source: source(`${KATHTHEOL}/fachschaft/wer-wir-sind/`),
  },
  {
    id: "kaththeol-auslandsbuero",
    department: "kaththeol",
    name: "Erasmus Kath. Theologie",
    about: "Studium im Ausland: Partneruniversitäten, Anmeldebogen",
    address: tuebingen("Liebermeisterstraße 12", "72076"),
    room: "EG, Raum 50",
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Prof. Dr. Stephan Winter",
        role: "Auslandskoordination",
        email: "austausch@kath-theologie.uni-tuebingen.de",
        phone: "+49 7071 29-72869",
        room: "EG, Raum 50",
      },
    ],
    email: "austausch@kath-theologie.uni-tuebingen.de",
    phone: "+49 7071 29-72869",
    web: `${KATHTHEOL}/studium/auslandsaufenthalte/im-ausland-studieren-outgoing-students/`,
    source: source(`${KATHTHEOL}/studium/ansprechpartnerinnen/`),
  },

  // ── Islamische Theologie (ZITh) ────────────────────────────────────────────
  {
    id: "zith-studienfachberatung",
    department: "zith",
    name: "Studienfachberatung Islamische Religionslehre",
    about: "Aufbau und Inhalte des Lehramtsstudiums (B.Ed./M.Ed.)",
    address: tuebingen("Liebermeisterstraße 18", "72076"),
    room: "Ebene 5, Raum 531",
    hours: [{ kind: "appointment", slots: slots([2], "12:00", "13:00") }],
    people: [
      {
        name: "Prof. Dr. Jörg Imran Schröter",
        role: "B.Ed. und M.Ed. Islamische Religionslehre",
        email: "joerg-imran.schroeter@uni-tuebingen.de",
        phone: "+49 7071 29-76935",
        room: "Ebene 5, Raum 531",
      },
    ],
    email: "joerg-imran.schroeter@uni-tuebingen.de",
    phone: "+49 7071 29-76935",
    web: `${ZITH}/studium/studienfachberatung/`,
    source: source(`${ZITH}/studium/studienfachberatung/`),
  },
  theologyPruefungsamt("zith"),
  {
    id: "zith-fachschaft",
    department: "zith",
    name: "Fachschaft Islamische Theologie",
    about: "Studentische Vertretung, Beratung für Erstsemester",
    address: tuebingen("Liebermeisterstraße 18", "72076"),
    hours: [],
    email: "fachschaft@zith.uni-tuebingen.de",
    web: `${ZITH}/studium/studienfachberatung/`,
    source: source(`${ZITH}/studium/studienfachberatung/`),
  },
  {
    id: "zith-auslandsbuero",
    department: "zith",
    name: "Erasmus Islamische Theologie",
    about: "Partnerhochschulen, Bewerbung; 9 bis 12 Monate vorher melden",
    address: tuebingen("Liebermeisterstraße 18", "72076"),
    room: "Ebene 5, Raum 532",
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Behzad Zibari",
        role: "Erasmus-Fachkoordination (Elternzeitvertretung)",
        email: "erasmus@zith.uni-tuebingen.de",
        phone: "+49 7071 29-75382",
        room: "Ebene 5, Raum 532",
      },
    ],
    email: "erasmus@zith.uni-tuebingen.de",
    phone: "+49 7071 29-75382",
    web: `${ZITH}/international/erasmus/`,
    source: source(`${ZITH}/international/erasmus/`),
  },
];
