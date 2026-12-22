/**
 * Contacts for Philosophisches Seminar and Fachbereich Geschichtswissenschaft.
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const PHILO = `${PHIL}/philosophie-rhetorik-medien/philosophisches-seminar`;
const HIST = `${PHIL}/geschichtswissenschaft`;

export const PHIL_PHIL_HIST_CONTACTS: readonly Contact[] = [
  // ── Philosophie ────────────────────────────────────────────────────────────
  {
    id: "philosophie-studienfachberatung",
    department: "philosophie",
    name: "Studienfachberatung Philosophie",
    about: "Studienfachberatung, BAföG-Bescheinigungen und studentisches Mentorat",
    address: tuebingen("Bursagasse 1", "72070"),
    hours: [
      {
        kind: "office",
        for: ["bachelor", "minor", "master"],
        audience: "bachelor",
        slots: slots([1], "09:00", "10:00"),
        room: "Raum 214",
        who: "Apl. Prof. Dr. Stefan Gerlach",
        email: "stefan.gerlach@uni-tuebingen.de",
      },
      {
        kind: "office",
        for: ["teaching"],
        audience: "teaching",
        slots: slots([1], "09:00", "10:00"),
        room: "Raum 312",
        who: "Dr. Eva-Maria Düringer",
        email: "eva-maria.dueringer@uni-tuebingen.de",
      },
      {
        kind: "walkIn",
        slots: slots([1], "17:00", "19:00"),
        room: "Raum 301",
        who: "Mentorat Philosophie",
      },
    ],
    people: [
      {
        name: "Apl. Prof. Dr. Stefan Gerlach",
        role: "B.A. & M.A. Philosophie",
        email: "stefan.gerlach@uni-tuebingen.de",
        phone: "+49 7071 29-76852",
        room: "Raum 214",
        for: ["bachelor", "minor", "master"],
      },
      {
        name: "Dr. Eva-Maria Düringer",
        role: "Lehramt Philosophie/Ethik (B.Ed./M.Ed.)",
        email: "eva-maria.dueringer@uni-tuebingen.de",
        phone: "+49 7071 29-78299",
        room: "Raum 312",
        for: ["teaching"],
      },
      {
        name: "Mentorat Philosophie",
        role: "Studentische Studienberatung",
        email: "mentorat@philosophie.uni-tuebingen.de",
        room: "Raum 301",
      },
    ],
    web: `${PHILO}/studium/beratungsangebot/`,
    source: { url: `${PHILO}/studium/beratungsangebot/`, checked: CHECKED },
  },
  philPruefungsamt("philosophie", [
    {
      name: "Angelique Gramm",
      role: "B.A. & M.A. Philosophie",
      phone: "+49 7071 29-75278",
      room: "Raum 1.25",
      for: ["bachelor", "minor", "master"],
    },
    {
      name: "Lisa-Marie van Wiele",
      role: "Lehramt Philosophie/Ethik",
      phone: "+49 7071 29-72573",
      room: "Raum 1.25",
      for: ["teaching"],
    },
  ]),
  {
    id: "philosophie-fachschaft",
    department: "philosophie",
    name: "Fachschaft Philosophie",
    about: "Studentische Vertretung am Philosophischen Seminar",
    address: tuebingen("Bursagasse 1", "72070"),
    room: "Cafete (2. OG)",
    hours: [{ kind: "meeting", slots: slots([2], "18:15"), room: "Cafete (2. OG)" }],
    email: "fachschaft@philosophie.uni-tuebingen.de",
    web: "https://fs-philo.de/",
    source: { url: "https://fs-philo.de/ueberuns/", checked: CHECKED },
  },
  {
    id: "philosophie-auslandsbuero",
    department: "philosophie",
    name: "Austauschprogramme & Erasmus Philosophie",
    about: "Beratung zu Austauschprogrammen und Erasmus+",
    address: tuebingen("Bursagasse 1", "72070"),
    room: "Raum 301",
    hours: [
      { kind: "office", slots: slots([3], "16:00", "17:00"), room: "Raum 301", who: "Antina Lücht", online: true },
    ],
    people: [
      {
        name: "Antina Lücht",
        role: "Austausch & Erasmus+",
        email: "exchange@philosophie.uni-tuebingen.de",
        room: "Raum 301",
      },
    ],
    email: "exchange@philosophie.uni-tuebingen.de",
    web: `${PHILO}/studium/austauschprogramme/`,
    source: { url: `${PHILO}/studium/austauschprogramme/`, checked: CHECKED },
  },

  // ── Geschichte ─────────────────────────────────────────────────────────────
  {
    id: "geschichte-studienfachberatung",
    department: "geschichte",
    name: "Studienfachberatung Geschichte",
    about: "Studienfachberatung, Anerkennungen und Bescheinigungen",
    address: tuebingen("Wilhelmstraße 36"),
    hours: [
      {
        kind: "walkIn",
        for: ["bachelor", "minor", "master"],
        audience: "bachelor",
        slots: slots([3], "13:00", "15:00"),
        room: "Raum 403",
        who: "Dr. Christian Kübler",
        email: "studienfachberatung@geschichte.uni-tuebingen.de",
      },
      {
        kind: "appointment",
        for: ["teaching"],
        audience: "teaching",
        slots: slots([2], "12:00", "13:00"),
        room: "Raum 129",
        who: "AOR Dr. Barbara Hanke",
        email: "beratung-lehramt@geschichte.uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Dr. Christian Kübler",
        role: "B.A. & M.A. Geschichtswissenschaft (keine tel. Beratung)",
        email: "studienfachberatung@geschichte.uni-tuebingen.de",
        room: "Raum 403",
        for: ["bachelor", "minor", "master"],
      },
      {
        name: "AOR Dr. Barbara Hanke",
        role: "Lehramt Geschichte (B.Ed./M.Ed.)",
        email: "beratung-lehramt@geschichte.uni-tuebingen.de",
        phone: "+49 7071 29-72313",
        room: "Raum 129",
        for: ["teaching"],
      },
    ],
    web: `${HIST}/studium/beratung-und-hilfe/studienfachberatung/bamalehramtplus/`,
    source: { url: `${HIST}/studium/beratung-und-hilfe/studienfachberatung/bamalehramtplus/`, checked: CHECKED },
  },
  philPruefungsamt("geschichte", [
    { name: "Sonja Bauer", role: "Geschichtswissenschaft", phone: "+49 7071 29-75291", room: "Raum 1.24" },
  ]),
  {
    id: "geschichte-fachschaft",
    department: "geschichte",
    name: "Fachschaft Geschichte",
    about: "Studentische Vertretung im Fachbereich Geschichtswissenschaft",
    address: tuebingen("Wilhelmstraße 36"),
    room: "U8",
    hours: [{ kind: "meeting", slots: slots([2], "20:00"), room: "U8" }],
    email: "gfsinfo@uni-tuebingen.de",
    web: `${HIST}/studium/fachschaft-geschichte/`,
    source: { url: `${HIST}/studium/fachschaft-geschichte/`, checked: CHECKED },
  },
  {
    id: "geschichte-auslandsbuero",
    department: "geschichte",
    name: "Erasmus-Koordination Geschichte",
    about: "Auslandsaufenthalte und Erasmus+ am Fachbereich Geschichtswissenschaft",
    address: tuebingen("Wilhelmstraße 36"),
    room: "Zimmer 225",
    hours: [],
    people: [
      {
        name: "PD Dr. Daniel Menning",
        role: "Erasmus-Koordination",
        email: "exchange@histsem.uni-tuebingen.de",
        room: "Zimmer 225",
      },
    ],
    email: "exchange@histsem.uni-tuebingen.de",
    web: `${HIST}/international/auslandsaufenthalte-fuer-tuebinger-studierende/`,
    source: { url: `${HIST}/international/auslandsaufenthalte-fuer-tuebinger-studierende/`, checked: CHECKED },
  },
];
