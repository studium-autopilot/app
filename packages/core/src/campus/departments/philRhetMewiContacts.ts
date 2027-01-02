/**
 * Contacts for Fachbereich Philosophie-Rhetorik-Medien: Allgemeine Rhetorik and Medienwissenschaft.
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const RHET = `${PHIL}/philosophie-rhetorik-medien/seminar-fuer-allgemeine-rhetorik`;
const MEWI = `${PHIL}/philosophie-rhetorik-medien/institut-fuer-medienwissenschaft`;

export const PHIL_RHET_MEWI_CONTACTS: readonly Contact[] = [
  // ── Rhetorik ───────────────────────────────────────────────────────────────
  // Two cards, as a card's own mail and page buttons open one address each.
  {
    id: "rhetorik-studienfachberatung",
    department: "rhetorik",
    for: ["bachelor", "minor"],
    name: "Studienfachberatung Rhetorik",
    about: "Studienaufbau, Semesterplanung, Prüfungsfristen und Anrechnung",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    people: [{ name: "Jonathan Peterseim", role: "Bachelor Allgemeine Rhetorik" }],
    email: "ba-beratung@rhetorik.uni-tuebingen.de",
    web: `${RHET}/studium/bachelor/`,
    source: { url: `${RHET}/studium/bachelor/`, checked: CHECKED },
  },
  {
    id: "rhetorik-master-studienfachberatung",
    department: "rhetorik",
    for: ["master"],
    name: "Studienfachberatung Rhetorik",
    about: "Studienaufbau, Semesterplanung, Prüfungsfristen und Anrechnung",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    people: [{ name: "Dr. Rebecca Kiderlen & Dr. Jutta Beck", role: "Master Allgemeine Rhetorik" }],
    email: "ma-beratung@rhetorik.uni-tuebingen.de",
    web: `${RHET}/studium/master/`,
    source: { url: `${RHET}/studium/master/`, checked: "2027-01-02" },
  },
  {
    id: "rhetorik-sekretariat",
    department: "rhetorik",
    name: "Sekretariat Allgemeine Rhetorik",
    about: "Abgabe von Attesten im Original und allgemeine Verwaltung",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 548",
    hours: [
      {
        kind: "office",
        slots: [...slots([1, 2, 3, 4, 5], "10:00", "12:00"), ...slots([1, 2, 3, 4], "14:00", "16:00")],
        room: "Raum 548",
      },
    ],
    email: "sekretariat@rhetorik.uni-tuebingen.de",
    phone: "+49 7071 29-78431",
    web: `${RHET}/team/sekretariat/`,
    source: { url: `${RHET}/institut/`, checked: CHECKED },
  },
  philPruefungsamt("rhetorik", [
    { name: "Angelika Hutt", role: "Allgemeine Rhetorik", phone: "+49 7071 29-76859", room: "Raum 1.03" },
  ]),
  {
    id: "rhetorik-fachschaft",
    department: "rhetorik",
    name: "Fachschaft Allgemeine Rhetorik",
    about: "Studentische Vertretung am Seminar für Allgemeine Rhetorik",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 141",
    hours: [{ kind: "meeting", slots: slots([3], "18:15", "19:00"), room: "Raum 141" }],
    email: "fachschaft@rhetorik.uni-tuebingen.de",
    web: "https://rhetnet.wordpress.com/",
    source: { url: "https://rhetnet.wordpress.com/", checked: CHECKED },
  },
  {
    id: "rhetorik-auslandsbuero",
    department: "rhetorik",
    name: "Auslandsstudium & Erasmus Rhetorik",
    about: "Auslandsfachkoordination Erasmus+ und CIVIS",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    people: [
      {
        name: "AR Dr. Jutta Beck",
        role: "Auslandsfachkoordination",
        email: "jutta.beck@uni-tuebingen.de",
        phone: "+49 7071 29-74264",
      },
    ],
    email: "jutta.beck@uni-tuebingen.de",
    phone: "+49 7071 29-74264",
    web: `${RHET}/studium/auslandsstudium/`,
    source: { url: `${RHET}/studium/auslandsstudium/`, checked: CHECKED },
  },

  // ── Medienwissenschaft ─────────────────────────────────────────────────────
  {
    id: "medienwissenschaft-studienfachberatung",
    department: "medienwissenschaft",
    name: "Studienfachberatung Medienwissenschaft",
    about: "Allgemeine Studienberatung B.A. und M.A. Medienwissenschaft",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      {
        kind: "appointment",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: slots([4], "10:00", "11:00"),
        room: "Raum 268",
        who: "Dr. Torsten Maurer",
        online: true,
        email: "torsten.maurer@uni-tuebingen.de",
      },
      {
        kind: "appointment",
        for: ["master"],
        audience: "master",
        slots: slots([1], "14:30", "15:30"),
        room: "Raum 255",
        who: "Dr. Anne Ulrich",
        online: true,
        email: "anne.ulrich@uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Dr. Torsten Maurer",
        role: "B.A. Medienwissenschaft",
        email: "torsten.maurer@uni-tuebingen.de",
        phone: "+49 7071 29-72356",
        room: "Raum 268",
        for: ["bachelor", "minor"],
      },
      {
        name: "Dr. Anne Ulrich",
        role: "M.A. Medienwissenschaft",
        email: "anne.ulrich@uni-tuebingen.de",
        phone: "+49 7071 29-78523",
        room: "Raum 255",
        for: ["master"],
      },
      {
        name: "Dr. Erwin Feyersinger",
        role: "M.A. Medienwissenschaft",
        email: "erwin.feyersinger@uni-tuebingen.de",
        phone: "+49 7071 29-78444",
        room: "Raum 208",
        for: ["master"],
      },
    ],
    web: `${MEWI}/studium/studienberatung/`,
    source: { url: `${MEWI}/studium/studienberatung/`, checked: CHECKED },
  },
  philPruefungsamt("medienwissenschaft", [
    { name: "Angelika Hutt", role: "Medienwissenschaft", phone: "+49 7071 29-76859", room: "Raum 1.03" },
  ]),
  {
    id: "medienwissenschaft-fachschaft",
    department: "medienwissenschaft",
    name: "Fachschaft Medienwissenschaft",
    about: "Studentische Vertretung am Institut für Medienwissenschaft",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    email: "fachschaft@medienwissenschaft.uni-tuebingen.de",
    web: `${MEWI}/service/fachschaft/`,
    source: { url: `${MEWI}/service/fachschaft/`, checked: CHECKED },
  },
  {
    id: "medienwissenschaft-auslandsbuero",
    department: "medienwissenschaft",
    name: "Internationales & Erasmus Medienwissenschaft",
    about: "Auslandssemester, Erasmus+, CIVIS und Learning Agreements",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 218 / 208",
    hours: [],
    people: [
      {
        name: "Dr. Giuliana Sorce",
        role: "Fachkoordination Austausch",
        email: "international@mewi.uni-tuebingen.de",
        phone: "+49 7071 29-76817",
        room: "Raum 218",
      },
      {
        name: "Dr. Erwin Feyersinger",
        role: "Learning Agreements & Anrechnung",
        email: "erwin.feyersinger@uni-tuebingen.de",
        phone: "+49 7071 29-78444",
        room: "Raum 208",
      },
    ],
    email: "international@mewi.uni-tuebingen.de",
    phone: "+49 7071 29-76817",
    web: `${MEWI}/internationales/fachkoordination-fuer-internationalen-austausch/`,
    source: { url: `${MEWI}/internationales/fachkoordination-fuer-internationalen-austausch/`, checked: CHECKED },
  },
];
