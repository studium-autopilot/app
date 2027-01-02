/**
 * Contacts for WiSo Sozialwissenschaften: Politikwissenschaft and Soziologie.
 */
import type { Contact } from "../types";
import { CHECKED, WISO_SOZ, ZPA, ZPA_COUNTER_HOURS, ZPA_WISO, slots, tuebingen } from "./helpers";

const IFP = `${WISO_SOZ}/politikwissenschaft`;
const IFS = `${WISO_SOZ}/soziologie`;

export const WISO_POL_SOZ_CONTACTS: readonly Contact[] = [
  // ── Politikwissenschaft ────────────────────────────────────────────────────
  {
    id: "politikwissenschaft-studienfachberatung",
    department: "politikwissenschaft",
    name: "Studienfachberatung Politikwissenschaft",
    about: "Studienplan, Anrechnungen und Fragen zum Studium",
    address: tuebingen("Melanchthonstraße 36"),
    hours: [
      {
        kind: "walkIn",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: slots([4], "15:30", "16:30"),
        room: "Zi. 103",
        who: "Olga Löblová, Ph.D.",
        email: "beratung-politik-ba@ifp.uni-tuebingen.de",
      },
      { kind: "mail", for: ["teaching", "master"], slots: [] },
    ],
    people: [
      {
        name: "Olga Löblová, Ph.D.",
        role: "Bachelor (HF/NF)",
        email: "beratung-politik-ba@ifp.uni-tuebingen.de",
        phone: "+49 7071 29-74998",
        room: "Zi. 103",
        for: ["bachelor", "minor"],
      },
      {
        name: "Dr. Martin Große Hüttmann",
        role: "Lehramt (B.Ed./M.Ed.) & M.A. MADRE",
        email: "grosse-huettmann@uni-tuebingen.de",
        phone: "+49 7071 29-72919",
        room: "Zi. 006",
        for: ["teaching", "master"],
      },
      {
        name: "Dr. Gabi Schlag",
        role: "M.A. Peace Research",
        email: "gabi.schlag@uni-tuebingen.de",
        phone: "+49 7071 29-76463",
        room: "Zi. 107",
        for: ["master"],
      },
      {
        name: "Dr. Mikko Kuisma",
        role: "M.A. Public Policy and Social Change",
        email: "mikko.kuisma@uni-tuebingen.de",
        phone: "+49 7071 29-75687",
        for: ["master"],
      },
      {
        name: "Dr. Mirjam Edel",
        role: "M.A. CMEPS & Austausch",
        email: "mirjam.edel@uni-tuebingen.de",
        phone: "+49 7071 29-78367",
        room: "Zi. 009",
        for: ["master"],
      },
      {
        name: "CMEPS-Assistenz",
        role: "Organisatorisches im M.A. CMEPS",
        email: "cmeps-assistant@ifp.uni-tuebingen.de",
        for: ["master"],
      },
    ],
    web: `${IFP}/studium/studienberatung/studienberatung-des-ifp/`,
    source: { url: `${IFP}/studium/studienberatung/studienberatung-des-ifp/`, checked: CHECKED },
  },
  {
    id: "politikwissenschaft-pruefungsamt",
    department: "politikwissenschaft",
    name: "Prüfungsamt Politikwissenschaft (ZPA)",
    about: "Prüfungsanmeldung, Verbuchung, Zeugnis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Irene Melchior, M.A.",
        role: "B.A., M.A. & Lehramt (B.Ed./M.Ed.)",
        email: "pa-politik@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-78216",
        room: "Raum 1.33",
      },
    ],
    email: "pa-politik@wiso.uni-tuebingen.de",
    phone: "+49 7071 29-78216",
    web: `${ZPA_WISO}/fachbereich-sozialwissenschaften/politikwissenschaft/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
  },
  {
    id: "politikwissenschaft-fachschaft",
    department: "politikwissenschaft",
    name: "Fachschaft Politik",
    about: "Fachschaftscafés, Altklausuren, Ersti-Woche, Gremien",
    address: tuebingen("Melanchthonstraße 36"),
    room: "Raum U2",
    hours: [
      { kind: "walkIn", slots: slots([1, 2, 4], "16:15", "17:45"), room: "Raum U2" },
      { kind: "meeting", slots: slots([3], "20:15"), room: "Raum U2" },
    ],
    email: "fs-politik@uni-tuebingen.de",
    web: "https://fs-politik.de/",
    source: { url: "https://fs-politik.de/fachschaftscafe/", checked: CHECKED },
  },
  {
    id: "politikwissenschaft-auslandsbuero",
    department: "politikwissenschaft",
    name: "Auslandsstudium am IfP (Erasmus+)",
    about: "Erasmus+, CIVIS, Auslandsaufenthalte",
    address: tuebingen("Melanchthonstraße 36"),
    room: "Zi. 009",
    hours: [
      {
        kind: "appointment",
        slots: [...slots([3], "09:30", "10:30"), ...slots([5], "09:00", "10:00")],
        who: "Dr. Mirjam Edel",
        booking: "https://ovidius.uni-tuebingen.de/ilias3/goto.php?target=prtf_4874410_15673&client_id=pr02",
      },
    ],
    people: [
      {
        name: "Dr. Mirjam Edel",
        role: "Erasmus-Fachkoordination",
        email: "erasmus@ifp.uni-tuebingen.de",
        phone: "+49 7071 29-78367",
        room: "Zi. 009",
      },
    ],
    email: "erasmus@ifp.uni-tuebingen.de",
    phone: "+49 7071 29-78367",
    web: `${IFP}/studium/studium/auslandsaufenthalte/`,
    source: { url: `${IFP}/studium/studium/auslandsaufenthalte/`, checked: CHECKED },
  },

  // ── Soziologie ─────────────────────────────────────────────────────────────
  {
    id: "soziologie-studienfachberatung",
    department: "soziologie",
    name: "Studienfachberatung Soziologie",
    about: "Studienorganisation, Anerkennung, Praktikaberatung",
    address: tuebingen("Wilhelmstraße 36"),
    room: "Zimmer 102",
    hours: [
      {
        kind: "appointment",
        slots: slots([3], "14:00", "16:00"),
        who: "Miriam El Khayat",
        booking: `${IFS}/studium/beratung/terminvereinbarung/`,
      },
    ],
    people: [
      {
        name: "Miriam El Khayat",
        role: "Studienfach- und Praktikaberatung",
        email: "studienberatung@ifsoz.uni-tuebingen.de",
        phone: "+49 7071 29-75497",
        room: "Zimmer 102",
      },
    ],
    email: "studienberatung@ifsoz.uni-tuebingen.de",
    phone: "+49 7071 29-75497",
    web: `${IFS}/studium/beratung/`,
    source: { url: `${IFS}/studium/beratung/`, checked: CHECKED },
  },
  {
    id: "soziologie-pruefungsamt",
    department: "soziologie",
    name: "Prüfungsamt Soziologie (ZPA)",
    about: "Prüfungsanmeldung, Verbuchung, Zeugnis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Stefan Löser",
        role: "Bachelor- und Masterstudiengänge Soziologie",
        email: "pa-soziologie@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-76864",
        room: "Raum 1.33",
      },
    ],
    email: "pa-soziologie@wiso.uni-tuebingen.de",
    phone: "+49 7071 29-76864",
    web: `${IFS}/studium/pruefungen/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
  },
  {
    id: "soziologie-fachschaft",
    department: "soziologie",
    name: "Fachschaft Soziologie",
    about: "Sozio-Café, Fachschaftstreffen, Vertretung am Institut",
    address: tuebingen("Wilhelmstraße 36"),
    room: "Raum 103",
    hours: [
      { kind: "meeting", slots: slots([1], "18:00"), room: "Raum 103" },
      { kind: "walkIn", slots: slots([2], "16:00"), room: "Raum 103" },
    ],
    email: "fs-soziologie@uni-tuebingen.de",
    web: "https://www.fs-soziologie.uni-tuebingen.de/",
    source: { url: "https://www.fs-soziologie.uni-tuebingen.de/", checked: CHECKED },
  },
  {
    id: "soziologie-auslandsbuero",
    department: "soziologie",
    name: "Auslandsstudium Soziologie (Erasmus+)",
    about: "Erasmus+, CIVIS, Partneruniversitäten",
    address: tuebingen("Wilhelmstraße 36"),
    hours: [],
    people: [{ name: "Dr. Marc Schwenzer", role: "Erasmus-Fachkoordinator", email: "erasmus@ifsoz.uni-tuebingen.de" }],
    email: "erasmus@ifsoz.uni-tuebingen.de",
    web: `${IFS}/international/studentischer-austausch/outgoing/`,
    source: { url: `${IFS}/international/studentischer-austausch/outgoing/`, checked: CHECKED },
  },
];
