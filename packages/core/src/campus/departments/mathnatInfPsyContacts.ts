/**
 * Contacts for MathNat departments: Informatik and Psychologie.
 */
import type { Contact } from "../types";
import { CHECKED, MNF, slots, tuebingen } from "./helpers";

const INF = `${MNF}/informatik`;
const PSY = `${MNF}/psychologie`;

export const MATHNAT_INF_PSY_CONTACTS: readonly Contact[] = [
  // ── Informatik ─────────────────────────────────────────────────────────────
  {
    id: "informatik-studienfachberatung",
    department: "informatik",
    name: "Studienberatung Informatik",
    about: "Studienfachliche & studentische Beratung für Informatik, Bio-, Medieninformatik, KogWis, ML",
    address: tuebingen("Sand 14", "72076"),
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Paul Stahl",
        role: "Studienfachberatung Informatik",
        email: "studienfachberatung@cs.uni-tuebingen.de",
      },
      {
        name: "Marcel Schoch",
        role: "Studentische Beratung (Inf, BioInf, ML, MedienInf)",
        email: "studienberatung@cs.uni-tuebingen.de",
      },
      {
        name: "Dr. Elisabeth Hein & Dr. Verena Seibold",
        role: "Kognitionswissenschaft",
        email: "studienberatung@kogwis.uni-tuebingen.de",
      },
      { name: "Holger Heidrich", role: "Medieninformatik", email: "medieninformatik@uni-tuebingen.de" },
      { name: "Dr. Markus Zimmermann", role: "Bioinformatik", email: "m.zimmermann@uni-tuebingen.de" },
    ],
    email: "studienfachberatung@cs.uni-tuebingen.de",
    web: `${INF}/studium/studierende/personen-und-kontakte/studienberatung/`,
    source: { url: `${INF}/studium/studierende/personen-und-kontakte/studienberatung/`, checked: CHECKED },
  },
  {
    id: "informatik-pruefungsamt",
    department: "informatik",
    name: "Prüfungsamt Informatik (ZPA)",
    about: "Prüfungsanmeldung, Atteste, Abschlussarbeiten und Zeugnisse",
    address: tuebingen("Wilhelmstraße 19"),
    hours: [
      { kind: "counter", slots: slots([1, 2, 3, 4], "10:00", "12:00"), room: "Raum 0.01" },
      {
        kind: "appointment",
        for: ["bachelor"],
        audience: "bachelor",
        slots: slots([4], "11:00", "13:00"),
        room: "Raum 1.21",
        who: "B.Sc. Informatik (Wieder)",
      },
      {
        kind: "appointment",
        for: ["master"],
        audience: "master",
        slots: slots([2, 4], "11:00", "12:00"),
        room: "Raum 1.21",
        who: "M.Sc. Informatik (Grauer)",
      },
      {
        kind: "appointment",
        slots: slots([4], "14:00", "16:00"),
        room: "Raum 1.28",
        who: "KogWis & ML (Döring)",
      },
      {
        kind: "phone",
        slots: [...slots([1], "11:00", "12:00"), ...slots([3], "13:00", "14:00")],
        who: "Bio-/Medieninformatik (Mischorr)",
        phone: "+49 7071 29-75991",
      },
    ],
    people: [
      {
        name: "Manuela Wieder",
        role: "B.Sc. Informatik",
        email: "pruefungsamt.informatik-bachelor@uni-tuebingen.de",
        phone: "+49 7071 29-77543",
        room: "Raum 1.21",
        for: ["bachelor"],
      },
      {
        name: "Nicole Grauer",
        role: "M.Sc. Informatik",
        email: "pruefungsamt.informatik-master@uni-tuebingen.de",
        phone: "+49 7071 29-75091",
        room: "Raum 1.21",
        for: ["master"],
      },
      {
        name: "Susanne Mischorr",
        role: "Bioinformatik & Medieninformatik",
        email: "pruefungsamt.bioinformatik@uni-tuebingen.de",
        phone: "+49 7071 29-75991",
        room: "Raum 1.17",
      },
      {
        name: "Claudia Döring",
        role: "Kognitionswissenschaft & Machine Learning",
        email: "pruefungsamt.kognitionswissenschaft@uni-tuebingen.de",
        phone: "+49 7071 29-77349",
        room: "Raum 1.28",
      },
    ],
    web: `${INF}/studium/studierende/personen-und-kontakte/pruefungssekretariate/`,
    source: { url: `${INF}/studium/studierende/personen-und-kontakte/pruefungssekretariate/`, checked: CHECKED },
  },
  {
    id: "informatik-fachschaft",
    department: "informatik",
    name: "Fachschaft Informatik (FSI)",
    about: "Studierendenvertretung Informatik, Bio-, Medieninformatik und Machine Learning",
    address: tuebingen("Sand 14", "72076"),
    hours: [],
    email: "fsi@fsi.uni-tuebingen.de",
    phone: "+49 7071 29-70413",
    web: "https://www.fsi.uni-tuebingen.de/",
    source: { url: "https://www.fsi.uni-tuebingen.de/", checked: CHECKED },
  },
  {
    id: "informatik-fachschaft-kogni",
    department: "informatik",
    name: "Fachschaft Kognitionswissenschaft (FSK)",
    about: "Studierendenvertretung Kognitionswissenschaft",
    address: tuebingen("Sand 14", "72076"),
    room: "Raum C102",
    hours: [{ kind: "meeting", slots: slots([4], "18:30"), room: "Raum A104" }],
    email: "kogni-fachschaft@fsi.uni-tuebingen.de",
    web: "https://www.fs-kogni.uni-tuebingen.de/",
    source: { url: "https://www.fs-kogni.uni-tuebingen.de/", checked: CHECKED },
  },
  {
    id: "informatik-auslandsbuero",
    department: "informatik",
    name: "Erasmus+ Informatik & KogWis",
    about: "Auslandsstudium Outgoing (Erasmus+ & außereuropäisch)",
    address: tuebingen("Sand 14", "72076"),
    hours: [],
    email: "erasmus@kogwis.uni-tuebingen.de",
    web: `${INF}/studium/studierende/internationales/studieren-im-ausland/`,
    source: { url: `${INF}/studium/studierende/internationales/studieren-im-ausland/`, checked: CHECKED },
  },

  // ── Psychologie ────────────────────────────────────────────────────────────
  {
    id: "psychologie-studienfachberatung",
    department: "psychologie",
    name: "Studienbüro Psychologie",
    about: "Studienfachberatung für Psychologie, Klinische Psychologie und Schulpsychologie",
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
        role: "B.Sc. & M.Sc. Psychologie, M.Sc. Schulpsychologie",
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
    // Schulpsychologie has another person there, with their own address and number (`hectorInstitutContacts.ts`).
    programmes: [
      "bsc-psychologie",
      "bsc-psychologie-polyvalent",
      "msc-psychologie",
      "msc-klinische-psychologie-und-psychotherapie",
    ],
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
