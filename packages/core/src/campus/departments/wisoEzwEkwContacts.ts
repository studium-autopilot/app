/**
 * Contacts for WiSo Sozialwissenschaften: Erziehungswissenschaft and Empirische Kulturwissenschaft (EKW).
 */
import type { Contact } from "../types";
import { BILDUNG, ERWACHSENENBILDUNG, SCHULFORSCHUNG, SOZIALPAEDAGOGIK } from "./educationPages";
import { CHECKED, WISO_SOZ, ZPA, ZPA_COUNTER_HOURS, ZPA_WISO, slots, tuebingen } from "./helpers";

const IFE = `${WISO_SOZ}/erziehungswissenschaft`;
const LUI = `${WISO_SOZ}/empirische-kulturwissenschaft`;

export const WISO_EZW_EKW_CONTACTS: readonly Contact[] = [
  // ── Erziehungswissenschaft ─────────────────────────────────────────────────
  {
    id: "erziehungswissenschaft-studienfachberatung",
    department: "erziehungswissenschaft",
    // Each master has an adviser of its own (`educationContacts.ts`).
    for: ["bachelor", "minor", "teaching"],
    name: "Studienfachberatung (IfE)",
    about: "Studienverlauf, Anrechnung und Fragen zum Studium",
    address: tuebingen("Münzgasse 26", "72070"),
    hours: [
      {
        kind: "walkIn",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: slots([4], "15:30", "17:00"),
        room: "Raum 111a",
        who: "Thorsten Zachary",
        email: "studienberatung.ba@ife.uni-tuebingen.de",
      },
      {
        kind: "appointment",
        for: ["teaching"],
        audience: "teaching",
        slots: slots([5], "14:30", "15:30"),
        room: "Raum 110",
        who: "PD Dr. Dr. Martin Harant",
        online: true,
        email: "martin.harant@ife.uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Thorsten Zachary",
        role: "B.A. Haupt- und Nebenfach",
        email: "studienberatung.ba@ife.uni-tuebingen.de",
        phone: "+49 7071 29-78312",
        room: "Raum 111a",
        for: ["bachelor", "minor"],
      },
      {
        name: "PD Dr. Dr. Martin Harant",
        role: "Bildungswissenschaften (B.Ed./M.Ed.)",
        email: "martin.harant@ife.uni-tuebingen.de",
        phone: "+49 7071 29-76722",
        room: "Raum 110",
        for: ["teaching"],
      },
    ],
    web: `${IFE}/studium/studienberatung-faq/`,
    source: { url: `${IFE}/studium/studienberatung-faq/`, checked: CHECKED },
  },
  {
    id: "erziehungswissenschaft-pruefungsamt",
    department: "erziehungswissenschaft",
    name: "Prüfungsamt Erziehungswissenschaft (ZPA)",
    about: "Prüfungsanmeldung, Verbuchung, Zeugnis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Susanne Kratzer-Binder",
        role: "B.A. Erziehungswissenschaft / Soziale Arbeit",
        email: "pa-ezw@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-72563",
        room: "Raum 1.28",
        for: ["bachelor", "minor"],
      },
      {
        name: "Susanne Kratzer-Binder",
        role: "M.A. Erwachsenenbildung, M.A. Schulforschung",
        email: "pa-ezw@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-72563",
        room: "Raum 1.28",
        programmes: [...ERWACHSENENBILDUNG, ...SCHULFORSCHUNG],
      },
      {
        name: "Daniela Junk, M.A.",
        role: "Bildungswissenschaften (B.Ed./M.Ed.)",
        email: "daniela.junk@uni-tuebingen.de",
        phone: "+49 7071 29-76746",
        room: "Raum 1.29",
        for: ["teaching"],
      },
      {
        name: "Weronika Jagiela",
        role: "M.Ed. Erweiterungsfach",
        email: "pa-ezw@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-74242",
        room: "Raum 1.31",
        for: ["teaching"],
      },
      {
        name: "Weronika Jagiela",
        role: "M.A. Bildung und Erziehung, M.A. Sozialpädagogik",
        email: "pa-ezw@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-74242",
        room: "Raum 1.31",
        programmes: [...BILDUNG, ...SOZIALPAEDAGOGIK],
      },
    ],
    email: "pa-ezw@wiso.uni-tuebingen.de",
    web: `${ZPA_WISO}/fachbereich-sozialwissenschaften/erziehungswissenschaft/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
  },
  {
    id: "erziehungswissenschaft-fachschaft",
    department: "erziehungswissenschaft",
    name: "Fachschaft Erziehungswissenschaft",
    about: "Orientierungswoche, Ersti-Guide, Vertretung am IfE",
    address: tuebingen("Münzgasse 26", "72070"),
    // Weekly Wed 19:00 meeting is only the Hauptbereich Erziehungswissenschaft (B.A./M.A.) subgroup;
    // BWS / Berufliches Lehramt has its own biweekly subgroup linked from `web`.
    hours: [{ kind: "meeting", for: ["bachelor", "minor", "master"], slots: slots([3], "19:00"), online: true }],
    email: "sef-info@uni-tuebingen.de",
    web: `${IFE}/studium/fachschaft/`,
    source: { url: `${IFE}/studium/fachschaft/hauptbereich-erziehungswissenschaft/`, checked: CHECKED },
  },
  {
    id: "erziehungswissenschaft-auslandsbuero",
    department: "erziehungswissenschaft",
    name: "Auslandsstudium am IfE (Erasmus+)",
    about: "Erasmus-Bewerbung, Partnerhochschulen",
    address: tuebingen("Münzgasse 26", "72070"),
    room: "Raum 07",
    hours: [{ kind: "mail", slots: [], email: "erasmus@ife.uni-tuebingen.de" }],
    people: [
      {
        name: "Salwa Achahboun, M.Ed.",
        role: "Erasmus-Koordination",
        email: "erasmus@ife.uni-tuebingen.de",
        room: "Raum 07",
      },
    ],
    email: "erasmus@ife.uni-tuebingen.de",
    web: `${IFE}/studium/studieren-im-ausland/studieren-mit-erasmus/`,
    source: { url: `${IFE}/studium/studieren-im-ausland/studieren-mit-erasmus/`, checked: CHECKED },
  },

  // ── Empirische Kulturwissenschaft (EKW) ────────────────────────────────────
  {
    id: "ekw-studienfachberatung",
    department: "ekw",
    name: "Studienfachberatung EKW (LUI)",
    about: "Studienaufbau, Schwerpunktbildung, Anerkennung",
    address: tuebingen("Burgsteige 11", "72070"),
    hours: [
      {
        kind: "walkIn",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: slots([4], "14:30", "16:00"),
        room: "5-Eck-Turm, Raum U 206",
        who: "Maribel Graf, M.A.",
        online: true,
        email: "ekw.studienberatung-ba@lui.uni-tuebingen.de",
      },
      {
        kind: "walkIn",
        for: ["master"],
        audience: "master",
        slots: slots([4], "14:30", "16:00"),
        who: "Dr. Alastair Mackie",
        email: "ekw.studienberatung-ma@lui.uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Maribel Graf, M.A.",
        role: "Studienfachberatung Bachelor",
        email: "ekw.studienberatung-ba@lui.uni-tuebingen.de",
        phone: "+49 7071 29-74048",
        room: "5-Eck-Turm, Raum U 206",
        for: ["bachelor", "minor"],
      },
      {
        name: "Dr. Alastair Mackie",
        role: "Studienfachberatung Master",
        email: "ekw.studienberatung-ma@lui.uni-tuebingen.de",
        phone: "+49 7071 29-75310",
        for: ["master"],
      },
    ],
    web: `${LUI}/studium/studienfachberatung/`,
    source: { url: `${LUI}/studium/studienfachberatung/`, checked: CHECKED },
  },
  {
    id: "ekw-pruefungsamt",
    department: "ekw",
    name: "Prüfungsamt EKW (ZPA)",
    about: "Prüfungsanmeldung, Verbuchung, Zeugnis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Irene Melchior, M.A.",
        role: "Bachelor- und Masterstudiengänge EKW",
        email: "pa-ekw@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-78216",
        room: "Raum 1.33",
      },
    ],
    email: "pa-ekw@wiso.uni-tuebingen.de",
    phone: "+49 7071 29-78216",
    web: `${ZPA_WISO}/fachbereich-sozialwissenschaften/empirische-kulturwissenschaft/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
  },
  {
    id: "ekw-fachschaft",
    department: "ekw",
    name: "Fachschaft EKW",
    about: "Beratung, Ersti-Wochenenden, Stammtische, Gremien",
    address: tuebingen("Burgsteige 11", "72070"),
    hours: [],
    email: "fachschaftekw@lui.uni-tuebingen.de",
    web: `${LUI}/institut/fachschaft/`,
    source: { url: `${LUI}/institut/fachschaft/`, checked: CHECKED },
  },
  {
    id: "ekw-auslandsbuero",
    department: "ekw",
    name: "Studium International (LUI)",
    about: "Erasmus+, CIVIS, Auslandsstudium und -praktikum",
    address: tuebingen("Burgsteige 11", "72070"),
    room: "Kalte Herberge, Raum DG/102",
    hours: [{ kind: "walkIn", slots: slots([3], "13:00", "15:00"), room: "Kalte Herberge, Raum DG/102" }],
    email: "info.international@lui.uni-tuebingen.de",
    web: `${LUI}/studium/studium-international/`,
    source: { url: `${LUI}/studium/studium-international/`, checked: CHECKED },
  },
];
