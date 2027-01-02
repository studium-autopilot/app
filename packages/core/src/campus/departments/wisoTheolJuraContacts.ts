/**
 * Contacts for Evangelische Theologie and Rechtswissenschaft (Jura).
 */
import type { Contact } from "../types";
import { CHECKED, EVTHEOL, JURA, ZPA, ZPA_COUNTER_HOURS, ZPA_WISO, slots, tuebingen } from "./helpers";

const JURA_OFFICE_SLOTS = [...slots([1, 2, 3, 5], "08:30", "12:00"), ...slots([1, 2, 4], "14:00", "16:00")];

export const WISO_THEOL_JURA_CONTACTS: readonly Contact[] = [
  // ── Evangelische Theologie ─────────────────────────────────────────────────
  {
    id: "evtheol-studienfachberatung",
    department: "evtheol",
    name: "Studienfachberatung (Studiendekanat)",
    about: "Studienplanung, Modulzuordnung, Anerkennung, BAföG",
    address: tuebingen("Liebermeisterstraße 12", "72076"),
    room: "Raum 240, 2. OG",
    hours: [{ kind: "mail", slots: [], email: "studiendekan@ev-theologie.uni-tuebingen.de" }],
    people: [
      {
        name: "Daniel Wörner",
        role: "Assistent des Studiendekans (erste Anlaufstelle)",
        email: "studiendekan@ev-theologie.uni-tuebingen.de",
        phone: "+49 7071 29-76051",
        room: "Raum 240, 2. OG",
      },
      {
        name: "Prof. Dr. Gerald Kretzschmar",
        role: "Studiendekan",
        email: "studiendekan@ev-theologie.uni-tuebingen.de",
        phone: "+49 7071 29-73315",
        room: "Raum 304, 3. OG",
      },
    ],
    email: "studiendekan@ev-theologie.uni-tuebingen.de",
    phone: "+49 7071 29-76051",
    web: `${EVTHEOL}/studium/studiendekanat/`,
    source: { url: `${EVTHEOL}/studium/studiendekanat/`, checked: CHECKED },
  },
  {
    id: "evtheol-pruefungsamt",
    department: "evtheol",
    name: "Prüfungsamt Theologien (ZPA)",
    about: "Prüfungen B.Ed., M.Ed., B.A.-Nebenfach",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Joel Kullen",
        role: "Theologien (B.Ed., M.Ed., B.A. NF)",
        email: "pa-theologien@uni-tuebingen.de",
        phone: "+49 7071 29-77936",
        room: "Raum 1.27",
      },
    ],
    email: "pa-theologien@uni-tuebingen.de",
    phone: "+49 7071 29-77936",
    web: `${ZPA_WISO}/theologien/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
  },
  {
    id: "evtheol-fachschaft",
    department: "evtheol",
    name: "Fachschaft Evangelische Theologie (FETT)",
    about: "Orientierungswoche, Beratung, Sitzungen, Gremien",
    address: tuebingen("Liebermeisterstraße 12", "72076"),
    hours: [{ kind: "meeting", slots: slots([2], "16:15"), room: "Seminarraum 4" }],
    email: "feth@uni-tuebingen.de",
    web: `${EVTHEOL}/studium/fachschaft/`,
    source: { url: `${EVTHEOL}/studium/fachschaft/`, checked: CHECKED },
  },
  {
    id: "evtheol-auslandsbuero",
    department: "evtheol",
    name: "Erasmus-Fachkoordination Ev. Theologie",
    about: "Erasmus-Partnerschaften und Nominierung",
    address: tuebingen("Liebermeisterstraße 12", "72076"),
    room: "Raum 204, 2. OG",
    hours: [{ kind: "mail", slots: [], email: "florian.zacher@uni-tuebingen.de" }],
    people: [
      {
        name: "Dr. Florian Zacher",
        role: "Erasmus-Fachkoordinator",
        email: "florian.zacher@uni-tuebingen.de",
        phone: "+49 7071 29-74902",
        room: "Raum 204, 2. OG",
      },
    ],
    email: "florian.zacher@uni-tuebingen.de",
    phone: "+49 7071 29-74902",
    web: `${EVTHEOL}/studium/studium-ausserhalb-tuebingens/erasmus/`,
    source: { url: `${EVTHEOL}/studium/studium-ausserhalb-tuebingens/erasmus/`, checked: CHECKED },
  },

  // ── Rechtswissenschaft (Jura) ──────────────────────────────────────────────
  // The two offices with what a Nebenfach student comes for; a Staatsexamen's are in `juraStateExamContacts.ts`.
  {
    id: "jura-studienfachberatung",
    department: "jura",
    for: ["minor"],
    name: "Studienfachberatung Jura",
    about: "Nebenfach Rechtswissenschaft, Studienaufbau, Anerkennung, Bescheinigungen",
    address: tuebingen("Geschwister-Scholl-Platz"),
    room: "1. Stock, Raum 140",
    hours: [
      { kind: "walkIn", slots: slots([1, 2, 3, 4, 5], "10:00", "12:00"), room: "Raum 140", who: "Daniel Höfer" },
      { kind: "office", slots: JURA_OFFICE_SLOTS, room: "2. Stock, Raum 239", who: "Christiane Meier" },
    ],
    people: [
      {
        name: "Daniel Höfer",
        role: "Studienfachberater",
        email: "studienfachberatung@jura.uni-tuebingen.de",
        phone: "+49 7071 29-76775",
        room: "Raum 140",
      },
      {
        name: "Christiane Meier, Ass. iur.",
        role: "Studienfachberaterin",
        email: "studienfachberatung@jura.uni-tuebingen.de",
        phone: "+49 7071 29-72129",
        room: "Raum 239",
      },
      {
        name: "Dr. Kordula Glander",
        role: "Studienfachberaterin",
        email: "studienfachberatung@jura.uni-tuebingen.de",
        phone: "+49 7071 29-76755",
        room: "Raum 140",
      },
    ],
    email: "studienfachberatung@jura.uni-tuebingen.de",
    phone: "+49 7071 29-76775",
    web: `${JURA}/studium/studienfachberatung/`,
    source: { url: `${JURA}/studium/studienfachberatung/`, checked: CHECKED },
  },
  {
    id: "jura-pruefungsamt",
    department: "jura",
    for: ["minor"],
    name: "Prüfungsamt der Juristischen Fakultät",
    about: "Prüfungsangelegenheiten, Formulare, Atteste",
    address: tuebingen("Geschwister-Scholl-Platz"),
    room: "2. OG, Raum 239",
    hours: [{ kind: "office", slots: JURA_OFFICE_SLOTS, room: "2. OG, Raum 239" }],
    email: "pruefungsamt@jura.uni-tuebingen.de",
    phone: "+49 7071 29-72129",
    web: `${JURA}/einrichtungen/pruefungsamt/`,
    source: { url: `${JURA}/einrichtungen/pruefungsamt/`, checked: CHECKED },
  },
  {
    id: "jura-fachschaft",
    department: "jura",
    for: ["minor"],
    name: "Freie Fachschaft Jura",
    about: "Studienstart, Tutorien, Beratung, Gremien",
    address: tuebingen("Geschwister-Scholl-Platz"),
    hours: [
      { kind: "office", slots: slots([2], "13:00", "13:30"), room: "Alte Physik, Raum 9" },
      { kind: "meeting", slots: slots([2], "20:00"), room: "Alte Archäologie, Raum 7" },
    ],
    email: "freiefs@jura.uni-tuebingen.de",
    web: `${JURA}/studium/fachschaften-und-studentische-gruppen/freie-fachschaft-jura/`,
    source: { url: `${JURA}/studium/fachschaften-und-studentische-gruppen/freie-fachschaft-jura/`, checked: CHECKED },
  },
  {
    id: "jura-auslandsbuero",
    department: "jura",
    name: "Erasmus+ Fachkoordination Jura",
    about: "Erasmus-Partnerschaften der Juristischen Fakultät",
    address: tuebingen("Geschwister-Scholl-Platz"),
    room: "Raum 017.5",
    hours: [{ kind: "mail", slots: [], email: "erasmus@jura.uni-tuebingen.de" }],
    people: [
      {
        name: "Laura Dias de Almeida",
        role: "Erasmus+ Fachkoordination",
        email: "erasmus@jura.uni-tuebingen.de",
        room: "Raum 017.5",
      },
    ],
    email: "erasmus@jura.uni-tuebingen.de",
    web: `${JURA}/studium/internationales/erasmus/`,
    source: { url: `${JURA}/studium/internationales/erasmus/`, checked: CHECKED },
  },
];
