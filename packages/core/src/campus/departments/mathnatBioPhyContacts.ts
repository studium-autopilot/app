/**
 * Contacts for MathNat departments: Biologie and Physik.
 */
import type { Contact } from "../types";
import { CHECKED, MNF, ZPA, ZPA_COUNTER_HOURS, ZPA_MNF, slots, tuebingen } from "./helpers";

const APP_PAGE = `${MNF}/physik/studium/studiengaenge/msc-astro-and-particle-physics/`;
const BIO = `${MNF}/biologie`;
const PHY = `${MNF}/physik`;
/** The programmes' families: NwT belongs to the Fachbereich Physik, whose other students have advisers of their own. */
const NWT = ["bed-nwt", "med-nwt"];
const NWT_PAGE = `${PHY}/studium/studiengaenge/bed-naturwissenschaft-und-technik-lehramt-gymnasium/`;
const READ_NWT = "2026-12-29";

export const MATHNAT_BIO_PHY_CONTACTS: readonly Contact[] = [
  // ── Biologie ───────────────────────────────────────────────────────────────
  {
    id: "biologie-studienfachberatung",
    department: "biologie",
    name: "Studienberatung Biologie (Studiendekanat)",
    about: "Fachstudienberatung B.Sc., B.Ed., M.Ed. und M.Sc. Biologie",
    address: tuebingen("Auf der Morgenstelle 28", "72076"),
    room: "Raum E5A28",
    hours: [
      { kind: "appointment", slots: slots([2], "10:00", "12:00"), room: "Raum E5A28", online: true },
      { kind: "phone", slots: slots([2], "13:00", "14:00"), phone: "+49 7071 29-76860" },
      { kind: "walkIn", slots: slots([3], "14:00", "16:00"), room: "Raum E5A28" },
    ],
    people: [
      {
        name: "Dr. Matthias Stoll",
        role: "Fachstudienberatung Biologie",
        email: "beratung@biologie.uni-tuebingen.de",
        phone: "+49 7071 29-76860",
        room: "Raum E5A28",
      },
    ],
    email: "beratung@biologie.uni-tuebingen.de",
    phone: "+49 7071 29-76860",
    web: `${BIO}/fachbereich/studiendekanat/`,
    source: { url: `${BIO}/fachbereich/studiendekanat/`, checked: CHECKED },
  },
  {
    id: "biologie-pruefungsamt",
    department: "biologie",
    name: "Prüfungsamt Biologie (ZPA)",
    about: "Prüfungen, Atteste und Zeugnisse",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Elke Wenger",
        role: "B.Sc. & M.Sc. Biologie",
        email: "pruefungsamt.biologie@uni-tuebingen.de",
        phone: "+49 7071 29-76136",
        room: "Raum 1.01a",
        for: ["bachelor", "master"],
      },
      {
        name: "Peter Seiler",
        role: "B.Ed. & M.Ed. Biologie",
        email: "pruefungsamt.biologie@uni-tuebingen.de",
        phone: "+49 7071 29-74239",
        room: "Raum 1.20",
        for: ["teaching"],
      },
    ],
    email: "pruefungsamt.biologie@uni-tuebingen.de",
    web: `${BIO}/fachbereich/pruefungsamt/`,
    source: { url: `${BIO}/fachbereich/pruefungsamt/`, checked: CHECKED },
  },
  {
    id: "biologie-fachschaft",
    department: "biologie",
    name: "Fachschaft Biologie",
    about: "Studierendenvertretung Biologie, Ersti-Infos und Skripte",
    address: tuebingen("Auf der Morgenstelle 28", "72076"),
    room: "Raum P32",
    hours: [
      {
        kind: "walkIn",
        slots: [...slots([1], "12:00", "14:00"), ...slots([2], "11:00", "12:00"), ...slots([4], "10:00", "12:00")],
        room: "Raum P32",
      },
      { kind: "meeting", slots: slots([2], "18:00"), room: "vor Raum P32" },
    ],
    email: "fsbio@uni-tuebingen.de",
    phone: "+49 7071 29-72606",
    web: "https://fsbiotuebingen.de/",
    source: { url: "https://fsbiotuebingen.de/", checked: CHECKED },
  },
  {
    id: "biologie-auslandsbuero",
    department: "biologie",
    name: "Erasmus+ Biologie",
    about: "Auslandsstudium Outgoing (Bewerbung über ILIAS)",
    address: tuebingen("Auf der Morgenstelle 28", "72076"),
    room: "Raum E5A28",
    hours: [],
    people: [{ name: "Dr. Matthias Stoll", role: "Erasmus-Koordination", email: "beratung@biologie.uni-tuebingen.de" }],
    email: "beratung@biologie.uni-tuebingen.de",
    phone: "+49 7071 29-76860",
    web: `${BIO}/studium/international/studieren-im-ausland/erasmus/`,
    source: { url: `${BIO}/studium/international/studieren-im-ausland/erasmus/`, checked: CHECKED },
  },

  // ── Physik ─────────────────────────────────────────────────────────────────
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
    source: { url: NWT_PAGE, checked: READ_NWT },
  },
  {
    id: "physik-studienfachberatung",
    department: "physik",
    programmes: ["bsc-physik", "msc-physik", "bed-physik", "med-physik"],
    name: "Studienfachberatung Physik",
    about: "Studienberatung B.Sc., M.Sc. und Lehramt Physik",
    address: tuebingen("Auf der Morgenstelle 14", "72076"),
    hours: [],
    people: [
      {
        name: "Dr. Anke Horneber",
        role: "B.Sc. & M.Sc. Physik",
        email: "anke.horneber@uni-tuebingen.de",
        for: ["bachelor", "master"],
      },
      {
        name: "Dr. Christoph Schäfer",
        role: "B.Sc. & M.Sc. Physik",
        email: "ch.schaefer@uni-tuebingen.de",
        for: ["bachelor", "master"],
      },
      {
        name: "Prof. Dr. Jan-Philipp Burde",
        role: "Lehramt B.Ed. & M.Ed. Physik",
        email: "Jan-Philipp.Burde@uni-tuebingen.de",
        for: ["teaching"],
      },
    ],
    web: `${PHY}/studium/beratung/`,
    source: { url: `${PHY}/studium/beratung/`, checked: CHECKED },
  },
  {
    id: "physik-app-studienfachberatung",
    department: "physik",
    programmes: ["msc-astro-and-particle-physics"],
    name: "Astro and Particle Physics",
    about: "Studienkoordination und Studienberatung",
    address: tuebingen("Auf der Morgenstelle 10", "72076"),
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Dr. Christoph Schäfer", role: "Studienkoordination", email: "ch.schaefer@uni-tuebingen.de" }],
    email: "ch.schaefer@uni-tuebingen.de",
    web: APP_PAGE,
    source: { url: APP_PAGE, checked: "2027-01-01" },
  },
  {
    id: "physik-pruefungsamt",
    department: "physik",
    name: "Prüfungsamt Physik (ZPA)",
    about: "Prüfungen, Atteste und Abschlussarbeiten",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Sandra Grahl",
        role: "B.Sc. & M.Sc. Physik, Astro and Particle Physics",
        email: "pruefungsamt.mathematik-physik@uni-tuebingen.de",
        phone: "+49 7071 29-76168",
        room: "Raum 1.01b",
        for: ["bachelor", "master"],
      },
      {
        name: "Tanja Mader",
        role: "B.Ed. & M.Ed. Physik, NwT",
        email: "pruefungsamt.lehramt@mnf.uni-tuebingen.de",
        phone: "+49 7071 29-76167",
        room: "Raum 1.15",
        for: ["teaching"],
      },
    ],
    web: `${ZPA_MNF}/zustaendigkeiten/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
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
    source: { url: NWT_PAGE, checked: READ_NWT },
  },
  {
    id: "physik-fachschaft",
    department: "physik",
    name: "Fachschaft Physik",
    about: "Studierendenvertretung am Fachbereich Physik",
    address: tuebingen("Auf der Morgenstelle 14", "72076"),
    room: "Raum D3P33",
    hours: [{ kind: "meeting", slots: slots([1], "16:15"), room: "Raum D3P33" }],
    email: "fsphysik@uni-tuebingen.de",
    web: "https://www.fsphysik.uni-tuebingen.de/",
    source: { url: "https://www.fsphysik.uni-tuebingen.de/", checked: CHECKED },
  },
  {
    id: "physik-auslandsbuero",
    department: "physik",
    name: "Erasmus+ Physik",
    about: "Austauschkoordination Fachbereich Physik",
    address: tuebingen("Auf der Morgenstelle 14", "72076"),
    room: "8. Stock, Raum Q40",
    hours: [],
    people: [
      {
        name: "Prof. Dr. Beatriz Olmos Sanchez",
        role: "Austauschkoordination",
        email: "beatriz.olmos-sanchez@uni-tuebingen.de",
        phone: "+49 7071 29-76785",
        room: "8. Stock, Raum Q40",
      },
    ],
    email: "beatriz.olmos-sanchez@uni-tuebingen.de",
    phone: "+49 7071 29-76785",
    web: `${PHY}/studium/international/`,
    source: { url: `${PHY}/studium/international/`, checked: CHECKED },
  },
];
