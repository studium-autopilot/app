/**
 * Contacts for Japanologie, Sinologie (with Chinesisch for teaching and Politik und Gesellschaft Ostasiens) and the
 * Slavisches Seminar.
 */
import type { Contact, Person } from "../types";
import { PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const CHECKED = "2027-01-02";
const JAP = `${PHIL}/asien-orient-wissenschaften/japanologie`;
const SINO = `${PHIL}/asien-orient-wissenschaften/sinologie`;
const SLAV = `${PHIL}/neuphilologie/slavisches-seminar`;
/** Japanologie takes bookings for every Sprechstunde in this course. */
const JAP_BOOKING = "https://moodle.zdv.uni-tuebingen.de/enrol/index.php?id=54";
const PGO = ["ma-politik-und-gesellschaft-ostasiens"];

const pruefungsamt = (department: string, people: readonly Person[]): Contact => {
  const office = philPruefungsamt(department, people);
  return { ...office, source: { ...office.source, checked: CHECKED } };
};

export const PHIL_ASIA_SLAVIC_CONTACTS: readonly Contact[] = [
  // ── Japanologie ────────────────────────────────────────────────────────────
  {
    id: "japanologie-studienfachberatung",
    department: "japanologie",
    name: "Studienfachberatung Japanologie",
    about: "Fachstudienberatung für Bachelor, Nebenfach und Master",
    address: tuebingen("Wilhelmstraße 90"),
    room: "Raum 201",
    hours: [
      {
        kind: "appointment",
        slots: slots([2], "11:00", "13:00"),
        room: "Raum 201",
        who: "Dr. Eva-Maria Meyer",
        booking: JAP_BOOKING,
      },
    ],
    email: "meyer@japanologie.uni-tuebingen.de",
    phone: "+49 7071 29-73986",
    web: `${JAP}/team/`,
    source: { url: `${JAP}/team/`, checked: CHECKED },
  },
  pruefungsamt("japanologie", [
    { name: "van Wiele", role: "Japanologie", phone: "+49 7071 29-72573", room: "Raum 1.25" },
  ]),
  {
    id: "japanologie-fachschaft",
    department: "japanologie",
    name: "Fachschaft Japanologie",
    about: "Vertretung der Studierenden, Hilfe für Erstsemester und Veranstaltungen",
    address: tuebingen("Wilhelmstraße 90"),
    hours: [],
    email: "fs-japanologie@listserv.uni-tuebingen.de",
    web: `${JAP}/studium/fachschaft/`,
    source: { url: `${JAP}/studium/fachschaft/`, checked: CHECKED },
  },
  {
    id: "japanologie-auslandsbuero",
    department: "japanologie",
    name: "Austauschkoordination Japanologie",
    about: "Austausch mit Partneruniversitäten in Japan und Einstufungstest Japanisch",
    address: tuebingen("Wilhelmstraße 90"),
    room: "Raum 202",
    hours: [
      {
        kind: "appointment",
        slots: slots([3], "14:00", "15:00"),
        room: "Raum 202",
        who: "Akemi Hamada M.A.",
        booking: JAP_BOOKING,
      },
    ],
    email: "akemi.hamada@uni-tuebingen.de",
    phone: "+49 7071 29-73975",
    web: `${JAP}/studium/auslandsstudium/`,
    source: { url: `${JAP}/team/`, checked: CHECKED },
  },

  // ── Sinologie ──────────────────────────────────────────────────────────────
  {
    id: "sinologie-studienfachberatung",
    department: "sinologie",
    programmes: ["hf-sinologie", "hf-sinologie-berufspraktisch", "nf-sinologie", "ma-sinologie"],
    name: "Studienfachberatung Sinologie",
    about: "Beratung für Bachelor und Master, BAföG und Einstufung nach einem Wechsel",
    address: tuebingen("Wilhelmstraße 133"),
    room: "Raum 36",
    hours: [
      { kind: "office", slots: slots([2, 4], "14:00", "16:00"), room: "Raum 36", who: "Dr. Ulrich Theobald" },
      { kind: "appointment", slots: [], room: "Raum 33–34", who: "Zhou Yi, M.A." },
    ],
    people: [
      {
        name: "Dr. Ulrich Theobald",
        role: "Studienberatung B.A. & M.A.",
        email: "ulrich.theobald@uni-tuebingen.de",
        phone: "+49 7071 29-72709",
        room: "Raum 36",
      },
      {
        name: "Zhou Yi, M.A.",
        role: "Einstufung von Chinesisch-Vorkenntnissen",
        email: "yi.zhou@uni-tuebingen.de",
        phone: "+49 7071 29-72707",
        room: "Raum 33–34",
      },
    ],
    web: `${SINO}/studium/studienberatung/`,
    source: { url: `${SINO}/studium/studienberatung/`, checked: CHECKED },
  },
  {
    id: "sinologie-lehramt-studienfachberatung",
    department: "sinologie",
    for: ["teaching"],
    name: "Studienfachberatung Lehramt Chinesisch",
    about: "Beratung für B.Ed. und M.Ed. Chinesisch und das Erweiterungsfach",
    address: tuebingen("Hintere Grabenstraße 26", "72070"),
    room: "Erich-Paulun-Institut am China Centrum Tübingen",
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Vera Schick, M.A.", role: "Lehramtsstudiengänge Chinesisch" }],
    email: "vera.schick@uni-tuebingen.de",
    phone: "+49 7071 29-72764",
    web: `${SINO}/studium/studienberatung/`,
    source: { url: `${SINO}/personen/sprach-und-lehrerausbildung/vera-schick-ma/`, checked: CHECKED },
  },
  {
    id: "sinologie-pgo-studienfachberatung",
    department: "sinologie",
    programmes: PGO,
    name: "Studienfachberatung PGO",
    about: "Geschäftsführung des M.A. Politik und Gesellschaft Ostasiens",
    address: tuebingen("Keplerstraße 2"),
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Stefan Braig, M.A.", role: "Geschäftsführer des Studiengangs" }],
    email: "stefan.braig@uni-tuebingen.de",
    phone: "+49 7071 29-72717",
    web: `${SINO}/studium/studiengaenge/ma-politik-und-gesellschaft-ostasiens/bewerbung-und-kontakt/`,
    source: {
      url: `${SINO}/studium/studiengaenge/ma-politik-und-gesellschaft-ostasiens/bewerbung-und-kontakt/`,
      checked: CHECKED,
    },
  },
  pruefungsamt("sinologie", [
    {
      name: "van Wiele",
      role: "Sinologie",
      phone: "+49 7071 29-72573",
      room: "Raum 1.25",
      programmes: ["hf-sinologie", "hf-sinologie-berufspraktisch", "nf-sinologie", "ma-sinologie"],
    },
    { name: "Höbel", role: "Lehramt Chinesisch", phone: "+49 7071 29-72911", room: "Raum 1.19", for: ["teaching"] },
    { name: "Nguyen", role: "PGO", phone: "+49 7071 29-77085", room: "Raum 1.31", programmes: PGO },
  ]),
  {
    id: "sinologie-fachschaft",
    department: "sinologie",
    name: "Fachschaft Sinologie",
    about: "Vertretung der Studierenden, Hilfe für Erstsemester und Veranstaltungen",
    address: tuebingen("Wilhelmstraße 133"),
    hours: [],
    email: "fs.sino@googlemail.com",
    web: `${SINO}/studium/fachschaft/`,
    source: { url: `${SINO}/studium/fachschaft/`, checked: CHECKED },
  },
  {
    id: "sinologie-auslandsbuero",
    department: "sinologie",
    name: "Erasmus & Anerkennung Sinologie",
    about: "Erasmus-Koordination und Anrechnung von Leistungen aus dem Ausland",
    address: tuebingen("Keplerstraße 2"),
    room: "Raum 307",
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Julia Fernández García, M.A.", role: "Erasmus-Koordinatorin" }],
    email: "julia.fernandez-garcia@uni-tuebingen.de",
    phone: "+49 7071 29-72704",
    web: `${SINO}/studium/auslandsstudium/`,
    source: {
      url: `${SINO}/personen/greater-china-studies/mitarbeiter-ausrichtung/julia-fernandez-garcia/`,
      checked: CHECKED,
    },
  },

  // ── Slavisches Seminar ─────────────────────────────────────────────────────
  {
    id: "slavistik-studienfachberatung",
    department: "slavistik",
    name: "Studienfachberatung Slavistik",
    about: "Allgemeine Studienberatung, auch für Russisch im Lehramt; eigene Zeiten in der vorlesungsfreien Zeit",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      { kind: "office", slots: slots([1], "11:00", "12:00"), room: "Raum 529", who: "Dr. Anja Gattnar" },
      { kind: "appointment", slots: [], room: "Raum 533", who: "Dr. Olena Saikovska" },
    ],
    email: "studienberatung@slavistik.uni-tuebingen.de",
    web: `${SLAV}/studium/studienberatung/`,
    source: { url: `${SLAV}/studium/studienberatung/`, checked: CHECKED },
  },
  pruefungsamt("slavistik", [
    {
      name: "Gramm",
      role: "Slavistik B.A. & M.A.",
      phone: "+49 7071 29-75278",
      room: "Raum 1.25",
      for: ["bachelor", "minor", "master"],
    },
    { name: "van Wiele", role: "Lehramt Russisch", phone: "+49 7071 29-72573", room: "Raum 1.25", for: ["teaching"] },
  ]),
  {
    id: "slavistik-fachschaft",
    department: "slavistik",
    name: "Fachschaft Slavistik",
    about: "Vertretung der Studierenden; Treffen 14-täglich mittwochs um 18 Uhr, Termine bitte erfragen",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    email: "fachschaft.slavistik.tuebingen@gmail.com",
    web: `${SLAV}/institut/fachschaft-slavistik/`,
    source: { url: `${SLAV}/institut/fachschaft-slavistik/`, checked: CHECKED },
  },
  {
    id: "slavistik-auslandsbuero",
    department: "slavistik",
    name: "Erasmus & BAföG Slavistik",
    about: "Beratung zu Auslandsaufenthalten und Leistungsbescheinigungen für das BAföG",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 534",
    hours: [
      { kind: "office", slots: slots([4], "13:00", "14:00"), room: "Raum 534", who: "Anastasiia Sergeeva, M.A." },
    ],
    email: "studienberatung@slavistik.uni-tuebingen.de",
    web: `${SLAV}/international/`,
    source: { url: `${SLAV}/studium/studienberatung/`, checked: CHECKED },
  },
];
