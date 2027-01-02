/**
 * Contacts for Fachbereich Altertums- und Kunstwissenschaften: Kunstgeschichte and Ur- und Frühgeschichte (UFG).
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const KHI = `${PHIL}/altertums-und-kunstwissenschaften/kunsthistorisches-institut`;
const UFG = `${PHIL}/altertums-und-kunstwissenschaften/ur-und-fruehgeschichte-und-archaeologie-des-mittelalters`;

export const PHIL_ALTERTUM_CONTACTS: readonly Contact[] = [
  // ── Kunstgeschichte ────────────────────────────────────────────────────────
  {
    id: "kunstgeschichte-studienfachberatung",
    department: "kunstgeschichte",
    name: "Studienberatung Kunstgeschichte",
    about: "Studentische Beratungsstelle (B.A.) und Fachberatung (M.A.)",
    address: tuebingen("Bursagasse 1", "72070"),
    hours: [
      {
        kind: "walkIn",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: slots([2], "11:00", "12:30"),
        who: "Julia Pace",
        email: "beratung@khi.uni-tuebingen.de",
      },
      {
        kind: "walkIn",
        for: ["master"],
        audience: "master",
        slots: slots([3], "16:00", "17:00"),
        room: "Raum 09",
        who: "Dr. phil. Paul Mellenthin",
        email: "paul.mellenthin@uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Julia Pace",
        role: "Studentische Beratungsstelle (B.A.)",
        email: "beratung@khi.uni-tuebingen.de",
        for: ["bachelor", "minor"],
      },
      {
        name: "Dr. phil. Paul Mellenthin",
        role: "M.A.-Studienfachberatung",
        email: "paul.mellenthin@uni-tuebingen.de",
        phone: "+49 7071 29-78783",
        room: "Raum 09",
        for: ["master"],
      },
    ],
    web: `${KHI}/studium/nuetzliche-informationen/beratungsangebote/`,
    source: { url: `${KHI}/studium/nuetzliche-informationen/beratungsangebote/`, checked: CHECKED },
  },
  philPruefungsamt("kunstgeschichte", [
    { name: "Angelique Gramm", role: "Kunstgeschichte", phone: "+49 7071 29-75278", room: "Raum 1.25" },
  ]),
  {
    id: "kunstgeschichte-fachschaft",
    department: "kunstgeschichte",
    name: "Fachschaft Kunstgeschichte",
    about: "Studentische Vertretung am Kunsthistorischen Institut",
    address: tuebingen("Bursagasse 1", "72070"),
    room: "Raum 117",
    hours: [{ kind: "meeting", slots: slots([2], "10:15", "12:00"), room: "Raum 117" }],
    email: "fachschaft.kunstgeschichte@khi.uni-tuebingen.de",
    web: `${KHI}/institut/fachschaft/`,
    source: { url: `${KHI}/institut/fachschaft/`, checked: CHECKED },
  },
  {
    id: "kunstgeschichte-auslandsbuero",
    department: "kunstgeschichte",
    name: "Auslandssemester & Erasmus (KHI)",
    about: "Ansprechpartner für Erasmus+ und CIVIS am KHI",
    address: tuebingen("Bursagasse 1", "72070"),
    room: "Raum 09 (rechter Burseneingang)",
    hours: [{ kind: "walkIn", slots: slots([3], "16:00", "17:00"), room: "Raum 09", who: "Dr. phil. Paul Mellenthin" }],
    people: [
      {
        name: "Dr. phil. Paul Mellenthin",
        role: "Erasmus+ & CIVIS",
        email: "paul.mellenthin@uni-tuebingen.de",
        phone: "+49 7071 29-78783",
        room: "Raum 09",
      },
    ],
    email: "paul.mellenthin@uni-tuebingen.de",
    phone: "+49 7071 29-78783",
    web: `${KHI}/studium/nuetzliche-informationen/auslandssemester/`,
    source: { url: `${KHI}/studium/nuetzliche-informationen/auslandssemester/`, checked: CHECKED },
  },

  // ── Ur- und Frühgeschichte (UFG) ───────────────────────────────────────────
  {
    id: "ufg-studienfachberatung",
    department: "ufg",
    name: "Studienfachberatung UFG",
    about: "Fachstudienberatung Bachelor und Master Ur- und Frühgeschichte",
    address: tuebingen("Burgsteige 11", "72070"),
    hours: [],
    people: [
      {
        name: "Dr. Jörg Petrasch",
        role: "Ur- und Frühgeschichte (B.A./M.A.)",
        email: "joerg.petrasch@uni-tuebingen.de",
        phone: "+49 7071 29-75456",
      },
      {
        name: "Prof. Dr. Harald Floss",
        role: "Ältere Urgeschichte",
        email: "harald.floss@uni-tuebingen.de",
        phone: "+49 7071 29-78916",
      },
      {
        name: "Dr. Attila Dézsi Schlingmann",
        role: "M.A. Archäologie des Mittelalters und der Neuzeit, Mo 16:00–18:00 und Di 12:00–14:00",
        email: "attila.dezsi@uni-tuebingen.de",
        phone: "+49 7071 29-74363",
        for: ["master"],
      },
      {
        name: "M.A. Archaeology",
        role: "Fragen zum Programm",
        email: "archaeology-master@ifu.uni-tuebingen.de",
        for: ["master"],
      },
    ],
    email: "joerg.petrasch@uni-tuebingen.de",
    phone: "+49 7071 29-75456",
    web: `${UFG}/studium/studienberatung/`,
    source: { url: `${UFG}/studium/studienberatung/`, checked: CHECKED },
  },
  philPruefungsamt("ufg", [
    {
      name: "Angelika Hutt",
      role: "Ur- und Frühgeschichte, Archaeology",
      phone: "+49 7071 29-76859",
      room: "Raum 1.03",
    },
  ]),
  {
    id: "ufg-fachschaft",
    department: "ufg",
    name: "Fachschaft UFG",
    about: "Studentische Vertretung der archäologischen Studiengänge",
    address: tuebingen("Burgsteige 11", "72070"),
    room: "Schloss Hohentübingen, Raum 214",
    hours: [],
    email: "fachschaft.ufg@ifu.uni-tuebingen.de",
    web: `${UFG}/studium/fachschaft/`,
    source: { url: `${UFG}/studium/fachschaft/kontakt/`, checked: CHECKED },
  },
  {
    id: "ufg-auslandsbuero",
    department: "ufg",
    name: "Erasmus-Beauftragter UFG",
    about: "Studierenden-Austausch und Erasmus am Institut für UFG",
    address: tuebingen("Burgsteige 11", "72070"),
    hours: [],
    people: [
      {
        name: "Prof. Dr. Martin Bartelheim",
        role: "Erasmus-Beauftragter",
        email: "martin.bartelheim@uni-tuebingen.de",
        phone: "+49 7071 29-72406",
      },
    ],
    email: "martin.bartelheim@uni-tuebingen.de",
    phone: "+49 7071 29-72406",
    web: `${UFG}/studium/studienberatung/`,
    source: { url: `${UFG}/studium/studienberatung/`, checked: CHECKED },
  },
];
