/**
 * Contacts for Asien-Orient-Institut: Ethnologie and Koreanistik.
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const ETHNO = `${PHIL}/asien-orient-wissenschaften/ethnologie`;
const KOR = `${PHIL}/asien-orient-wissenschaften/koreanistik`;

export const PHIL_AOI_CONTACTS: readonly Contact[] = [
  // ── Ethnologie ─────────────────────────────────────────────────────────────
  {
    id: "ethnologie-studienfachberatung",
    department: "ethnologie",
    name: "Studienfachberatung Ethnologie",
    about: "Fachstudienberatung B.A. und M.A. Ethnologie",
    address: tuebingen("Burgsteige 11", "72070"),
    room: "Schloss Hohentübingen, Raum 134",
    hours: [
      { kind: "office", slots: slots([2], "11:00", "12:00"), room: "Raum 134", who: "Dr. Maximilian Priester-Lasch" },
    ],
    people: [
      {
        name: "Dr. Maximilian Priester-Lasch",
        role: "Fachstudienberatung B.A. & M.A.",
        email: "studienberatung@ethno.uni-tuebingen.de",
        phone: "+49 7071 29-75454",
        room: "Raum 134",
      },
      {
        name: "Prof. Dr. Gabriele Alex",
        role: "M.A. Ethnologie",
        email: "gabriele.alex@uni-tuebingen.de",
        phone: "+49 7071 29-78538",
        room: "Raum 127",
        for: ["master"],
      },
    ],
    email: "studienberatung@ethno.uni-tuebingen.de",
    phone: "+49 7071 29-75454",
    web: `${ETHNO}/studium/beratung-organisation/studienfachberatung/`,
    source: { url: `${ETHNO}/abteilung/mitarbeiterinnen/`, checked: CHECKED },
  },
  philPruefungsamt("ethnologie", [
    { name: "Mathias Pfefferle", role: "Ethnologie", phone: "+49 7071 29-74359", room: "Raum 1.27" },
  ]),
  {
    id: "ethnologie-fachschaft",
    department: "ethnologie",
    name: "Fachschaft Ethnologie",
    about: "Vertretung der Abteilung für Ethnologie (Sozial- und Kulturanthropologie)",
    address: tuebingen("Burgsteige 11", "72070"),
    hours: [],
    email: "fs.sozialkulturanthro@gmail.com",
    web: `${ETHNO}/abteilung/fachschaft/`,
    source: { url: `${ETHNO}/abteilung/fachschaft/`, checked: CHECKED },
  },
  {
    id: "ethnologie-auslandsbuero",
    department: "ethnologie",
    name: "Erasmus+ & CIVIS Ethnologie",
    about: "Auslandsstudium, Erasmus+ und CIVIS in der Abteilung Ethnologie",
    address: tuebingen("Burgsteige 11", "72070"),
    hours: [],
    email: "erasmus@ethno.uni-tuebingen.de",
    web: `${ETHNO}/studium/international/outgoing-erasmus-civis/`,
    source: { url: `${ETHNO}/studium/international/outgoing-erasmus-civis/`, checked: CHECKED },
  },

  // ── Koreanistik ────────────────────────────────────────────────────────────
  {
    id: "koreanistik-studienfachberatung",
    department: "koreanistik",
    name: "Studienfachberatung Koreanistik",
    about: "Studienberatung Bachelor, Master, BAföG und Sprachkurse",
    address: tuebingen("Wilhelmstraße 133"),
    hours: [
      {
        kind: "appointment",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: slots([5], "13:00", "15:00"),
        room: "Raum 61",
        who: "Jun.-Prof. Dr. Yewon Lee",
        booking: "https://calendly.com/yewon-lee-1/office-hours",
        email: "yewon.lee@uni-tuebingen.de",
      },
      {
        kind: "appointment",
        for: ["master"],
        audience: "master",
        slots: slots([3], "14:00", "16:00"),
        room: "Raum 56",
        who: "Birgit Geipel, Ph.D.",
        booking: "https://www.supersaas.de/schedule/KoreanistikSprechstunde/Sprechstunde_Geipel",
        email: "birgit.geipel@uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Jun.-Prof. Dr. Yewon Lee",
        role: "B.A. Koreanistik & BAföG",
        email: "yewon.lee@uni-tuebingen.de",
        phone: "+49 7071 29-72724",
        room: "Raum 61",
        for: ["bachelor", "minor"],
      },
      {
        name: "Birgit Geipel, Ph.D.",
        role: "M.A. & Auslandsstudium",
        email: "birgit.geipel@uni-tuebingen.de",
        phone: "+49 7071 29-72705",
        room: "Raum 56",
        for: ["master"],
      },
      {
        name: "Euna Kim, Ph.D.",
        role: "Sprachkurse",
        email: "euna.kim@uni-tuebingen.de",
        phone: "+49 7071 29-72700",
        room: "Raum 58",
      },
    ],
    web: `${KOR}/studium/informationen-zum-studium/studienberatung/`,
    source: { url: `${KOR}/team/lee-yewon/`, checked: CHECKED },
  },
  philPruefungsamt("koreanistik", [
    { name: "Nguyen", role: "Koreanistik", phone: "+49 7071 29-77085", room: "Raum 1.31" },
  ]),
  {
    id: "koreanistik-fachschaft",
    department: "koreanistik",
    name: "Fachschaft Koreanistik",
    about: "Studentische Vertretung der Abteilung für Koreanistik",
    address: tuebingen("Wilhelmstraße 133"),
    hours: [],
    email: "fachschaft.koreanistik.tueb@gmail.com",
    web: `${KOR}/abteilung/fachschaft-und-alumni/`,
    source: { url: `${KOR}/abteilung/fachschaft-und-alumni/`, checked: CHECKED },
  },
  {
    id: "koreanistik-auslandsbuero",
    department: "koreanistik",
    name: "Auslandsstudium & TUCKU (Korea)",
    about: "Integriertes Auslandsjahr an der Korea University in Seoul und Stipendien",
    address: tuebingen("Wilhelmstraße 133"),
    room: "Raum 56",
    hours: [
      {
        kind: "appointment",
        slots: slots([3], "14:00", "16:00"),
        room: "Raum 56",
        who: "Birgit Geipel, Ph.D.",
        booking: "https://www.supersaas.de/schedule/KoreanistikSprechstunde/Sprechstunde_Geipel",
      },
    ],
    people: [
      {
        name: "Birgit Geipel, Ph.D.",
        role: "Auslandsstudium & TUCKU",
        email: "birgit.geipel@uni-tuebingen.de",
        phone: "+49 7071 29-72705",
        room: "Raum 56",
      },
    ],
    email: "birgit.geipel@uni-tuebingen.de",
    phone: "+49 7071 29-72705",
    web: `${KOR}/tucku/`,
    source: { url: `${KOR}/team/geipel-birgit/`, checked: CHECKED },
  },
];
