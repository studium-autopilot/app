/**
 * Contacts for the Fachbereich Psychologie, listed with the Informatik's (`mathnatInfPsyContacts.ts`).
 */
import type { Contact } from "../types";
import { CHECKED, MNF, slots, tuebingen } from "./helpers";

const PSY = `${MNF}/psychologie`;

export const PSYCHOLOGIE_CONTACTS: readonly Contact[] = [
  {
    id: "psychologie-studienfachberatung",
    department: "psychologie",
    name: "Studienbüro Psychologie",
    about: "Studienfachberatung B.Sc. und M.Sc. Psychologie sowie Klinische Psychologie",
    address: tuebingen("Schleichstraße 4", "72076"),
    room: "Raum 4.432",
    hours: [
      {
        kind: "walkIn",
        slots: [...slots([2], "10:00", "12:00"), ...slots([2], "13:30", "15:30"), ...slots([4], "10:00", "11:00")],
        room: "Raum 4.432, auch telefonisch",
      },
    ],
    people: [
      {
        name: "Dr. Petra Augurzky",
        role: "B.Sc. & M.Sc. Psychologie",
        email: "studienberatung@psycho.uni-tuebingen.de",
        phone: "+49 7071 29-75626",
      },
      {
        name: "Mirjam Groß",
        role: "B.Sc. polyvalent & M.Sc. KliPP",
        email: "studienberatung@psycho.uni-tuebingen.de",
        phone: "+49 7071 29-74581",
      },
    ],
    email: "studienberatung@psycho.uni-tuebingen.de",
    phone: "+49 7071 29-75626",
    web: `${PSY}/studium/studienberatung-und-studienfachberatung/studienbuero-psychologie/`,
    source: {
      url: `${PSY}/studium/studienberatung-und-studienfachberatung/studienbuero-psychologie/`,
      checked: CHECKED,
    },
  },
  {
    id: "psychologie-pruefungsamt",
    department: "psychologie",
    name: "Prüfungsamt Psychologie (ZPA)",
    about: "Prüfungsanmeldung, Atteste, Anerkennungen und Abschlussarbeiten",
    address: tuebingen("Wilhelmstraße 19"),
    hours: [
      { kind: "counter", slots: slots([1, 2, 3, 4], "10:00", "12:00"), room: "Raum 0.01" },
      { kind: "appointment", slots: slots([2, 4], "11:00", "12:00"), who: "Nicole Grauer" },
    ],
    people: [
      {
        name: "Nicole Grauer",
        role: "B.Sc., M.Sc. Psychologie & KliPP",
        email: "pruefungsamt.psychologie2@uni-tuebingen.de",
        phone: "+49 7071 29-75091",
      },
      {
        name: "Claudia Döring",
        role: "M.Sc. Schulpsychologie",
        email: "pruefungsamt.psychologie@uni-tuebingen.de",
        phone: "+49 7071 29-77349",
        for: ["master"],
      },
    ],
    email: "pruefungsamt.psychologie2@uni-tuebingen.de",
    phone: "+49 7071 29-75091",
    web: `${PSY}/fachbereich/gremien/pruefungsamt-psychologie/`,
    source: { url: `${PSY}/fachbereich/gremien/pruefungsamt-psychologie/`, checked: CHECKED },
  },
  {
    id: "psychologie-fachschaft",
    department: "psychologie",
    name: "Fachschaft Psychologie",
    about: "Studierendenvertretung am Psychologischen Institut",
    address: tuebingen("Schleichstraße 4", "72076"),
    room: "Raum 4.221",
    hours: [{ kind: "meeting", slots: slots([2], "18:15"), room: "Raum 4.221" }],
    email: "fachschaft@psycho.uni-tuebingen.de",
    web: `${PSY}/studium/fachschaft/`,
    source: { url: `${PSY}/studium/fachschaft/`, checked: CHECKED },
  },
  {
    id: "psychologie-auslandsbuero",
    department: "psychologie",
    name: "Auslandsstudium & Erasmus+ Psychologie",
    about: "Beratung und Bewerbung für Auslandssemester",
    address: tuebingen("Schleichstraße 4", "72076"),
    hours: [],
    email: "auslandssemester@psycho.uni-tuebingen.de",
    web: `${PSY}/studium/im-studium/auslandssemester/`,
    source: { url: `${PSY}/studium/im-studium/auslandssemester/`, checked: CHECKED },
  },
];
