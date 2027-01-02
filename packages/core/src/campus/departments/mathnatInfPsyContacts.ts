/**
 * Contacts for MathNat departments: Informatik and Psychologie.
 */
import type { Contact } from "../types";
import { CHECKED, MNF, slots, tuebingen } from "./helpers";
import { PSYCHOLOGIE_CONTACTS } from "./psychologieContacts";

const INF = `${MNF}/informatik`;
const INF_LEHRAMT = `${INF}/studium/studierende/lehre-studienorganisation/studiengaenge/informatik-lehramt/`;
const READ_LEHRAMT = "2026-12-29";
/** The day these offices' pages were last read. */
const READ = "2027-01-01";

/** The Fachbereich's programmes by who advises and examines them, as families (the id without the PO). */
const INFORMATIK = ["bsc-informatik", "msc-informatik", "nf-informatik"];
const BIOINFORMATIK = ["bsc-bioinformatik", "msc-bioinformatik"];
const KOGNI = ["bsc-kognitionswissenschaft", "msc-kognitionswissenschaft"];
const MEDIENINFORMATIK = ["bsc-medieninformatik", "msc-medieninformatik"];
const MEDIZININFORMATIK = ["bsc-medizininformatik", "msc-medizininformatik"];
const MACHINE_LEARNING = ["msc-machine-learning"];

export const MATHNAT_INF_PSY_CONTACTS: readonly Contact[] = [
  // ── Informatik ─────────────────────────────────────────────────────────────
  {
    id: "informatik-studienfachberatung",
    department: "informatik",
    for: ["bachelor", "master", "minor"],
    name: "Studienberatung Informatik",
    about: "Fragen zu Prüfungsordnung, Modulhandbuch, Anrechnung und Organisation des Studiums",
    address: tuebingen("Sand 14", "72076"),
    hours: [
      { kind: "mail", slots: [], programmes: INFORMATIK },
      { kind: "mail", slots: [], programmes: MACHINE_LEARNING, email: "matthias.hein@uni-tuebingen.de" },
      { kind: "mail", slots: [], programmes: BIOINFORMATIK, email: "m.zimmermann@uni-tuebingen.de" },
      { kind: "mail", slots: [], programmes: KOGNI, email: "studienberatung@kogwis.uni-tuebingen.de" },
      { kind: "mail", slots: [], programmes: MEDIENINFORMATIK, email: "medieninformatik@uni-tuebingen.de" },
      { kind: "mail", slots: [], programmes: MEDIZININFORMATIK, email: "medizininformatik@uni-tuebingen.de" },
    ],
    people: [
      {
        name: "Paul Stahl",
        role: "Studienfachberatung Informatik",
        email: "studienfachberatung@cs.uni-tuebingen.de",
        programmes: INFORMATIK,
      },
      {
        name: "Prof. Hein",
        role: "Studienfachberatung Machine Learning",
        email: "matthias.hein@uni-tuebingen.de",
        programmes: MACHINE_LEARNING,
      },
      {
        name: "Dr. Elisabeth Hein & Dr. Verena Seibold",
        role: "Studienfachberatung Kognitionswissenschaft",
        email: "studienberatung@kogwis.uni-tuebingen.de",
        programmes: KOGNI,
      },
      {
        name: "Holger Heidrich",
        role: "Studienfachberatung Medieninformatik",
        email: "medieninformatik@uni-tuebingen.de",
        programmes: MEDIENINFORMATIK,
      },
      {
        name: "Dr. Markus Zimmermann",
        role: "Studienfachberatung Bioinformatik",
        email: "m.zimmermann@uni-tuebingen.de",
        programmes: BIOINFORMATIK,
      },
      {
        name: "Prof. Walter",
        role: "Studienfachberatung Medizininformatik B.Sc.",
        email: "medizininformatik@uni-tuebingen.de",
        programmes: ["bsc-medizininformatik"],
      },
      {
        name: "Prof. Pfeifer",
        role: "Studienfachberatung Medizininformatik M.Sc.",
        email: "medizininformatik@uni-tuebingen.de",
        programmes: ["msc-medizininformatik"],
      },
      {
        name: "Marcel Schoch",
        role: "Beratung durch Studierende",
        email: "studienberatung@cs.uni-tuebingen.de",
        programmes: [...INFORMATIK, ...BIOINFORMATIK, ...MACHINE_LEARNING, ...MEDIENINFORMATIK, ...MEDIZININFORMATIK],
      },
      {
        name: "Aida Rostami",
        role: "Beratung durch Studierende",
        email: "kogni-beratung@fsi.uni-tuebingen.de",
        programmes: KOGNI,
      },
    ],
    email: "studienfachberatung@cs.uni-tuebingen.de",
    web: `${INF}/studium/studierende/personen-und-kontakte/studienberatung/`,
    source: { url: `${INF}/studium/studierende/personen-und-kontakte/studienberatung/`, checked: READ },
  },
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
    source: { url: INF_LEHRAMT, checked: READ_LEHRAMT },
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
        programmes: ["bsc-informatik", "nf-informatik"],
        slots: slots([4], "11:00", "13:00"),
        room: "Raum 1.21",
        who: "Manuela Wieder",
      },
      {
        kind: "appointment",
        programmes: ["msc-informatik"],
        slots: slots([2, 4], "11:00", "12:00"),
        room: "Raum 1.21",
        who: "Nicole Grauer",
      },
      {
        kind: "appointment",
        programmes: [...KOGNI, ...MACHINE_LEARNING],
        slots: slots([4], "14:00", "16:00"),
        room: "Raum 1.28",
        who: "Claudia Döring",
      },
      {
        kind: "phone",
        programmes: [...BIOINFORMATIK, ...MEDIENINFORMATIK, ...MEDIZININFORMATIK],
        slots: [...slots([1], "11:00", "12:00"), ...slots([3], "13:00", "14:00")],
        who: "Susanne Mischorr",
        phone: "+49 7071 29-75991",
      },
      {
        kind: "appointment",
        for: ["teaching"],
        audience: "teaching",
        slots: slots([2], "09:00", "11:00"),
        room: "Raum 1.15",
        who: "Lehramt Informatik (Mader)",
      },
    ],
    people: [
      {
        name: "Manuela Wieder",
        role: "B.Sc. & Nebenfach Informatik",
        email: "pruefungsamt.informatik-bachelor@uni-tuebingen.de",
        phone: "+49 7071 29-77543",
        room: "Raum 1.21",
        programmes: ["bsc-informatik", "nf-informatik"],
      },
      {
        name: "Nicole Grauer",
        role: "M.Sc. Informatik",
        email: "pruefungsamt.informatik-master@uni-tuebingen.de",
        phone: "+49 7071 29-75091",
        room: "Raum 1.21",
        programmes: ["msc-informatik"],
      },
      {
        name: "Susanne Mischorr",
        role: "Bioinformatik",
        email: "pruefungsamt.bioinformatik@uni-tuebingen.de",
        phone: "+49 7071 29-75991",
        room: "Raum 1.17",
        programmes: BIOINFORMATIK,
      },
      {
        name: "Susanne Mischorr",
        role: "Medieninformatik",
        email: "pruefungsamt.medieninformatik@uni-tuebingen.de",
        phone: "+49 7071 29-75991",
        room: "Raum 1.17",
        programmes: MEDIENINFORMATIK,
      },
      {
        name: "Susanne Mischorr",
        role: "Medizininformatik",
        email: "pruefungsamt.medizininformatik@uni-tuebingen.de",
        phone: "+49 7071 29-75991",
        room: "Raum 1.17",
        programmes: MEDIZININFORMATIK,
      },
      {
        name: "Claudia Döring",
        role: "Kognitionswissenschaft & Machine Learning",
        email: "pruefungsamt.kognitionswissenschaft@uni-tuebingen.de",
        phone: "+49 7071 29-77349",
        room: "Raum 1.28",
        programmes: [...KOGNI, ...MACHINE_LEARNING],
      },
      {
        name: "Tanja Mader",
        role: "B.Ed. & M.Ed. Informatik",
        email: "pruefungsamt.lehramt@mnf.uni-tuebingen.de",
        phone: "+49 7071 29-76167",
        room: "Raum 1.15",
        for: ["teaching"],
      },
    ],
    web: `${INF}/studium/studierende/personen-und-kontakte/pruefungssekretariate/`,
    source: { url: `${INF}/studium/studierende/personen-und-kontakte/pruefungssekretariate/`, checked: READ },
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
    programmes: KOGNI,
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
  ...PSYCHOLOGIE_CONTACTS,
];
