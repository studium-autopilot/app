/**
 * Contacts for MathNat departments: Chemie and Mathematik.
 */
import type { Contact } from "../types";
import { CHECKED, MNF, ZPA, ZPA_COUNTER_HOURS, slots, tuebingen } from "./helpers";

const CHEM = `${MNF}/chemie`;
const MATH = `${MNF}/mathematik/fachbereich/studium-und-lehre`;

export const MATHNAT_CHEM_MATH_CONTACTS: readonly Contact[] = [
  // ── Chemie ─────────────────────────────────────────────────────────────────
  {
    id: "chemie-studienfachberatung",
    department: "chemie",
    name: "Studienberatung Chemie",
    about: "Studienberatung B.Sc., M.Sc. und Lehramt Chemie",
    address: tuebingen("Auf der Morgenstelle 18", "72076"),
    hours: [],
    people: [
      {
        name: "Dr. Hartmut Schubert",
        role: "B.Sc. Chemie",
        email: "hartmut.schubert@uni-tuebingen.de",
        phone: "+49 7071 29-75480",
        room: "Raum A 7A32",
        for: ["bachelor"],
      },
      {
        name: "Prof. Dr. Doris Kunz",
        role: "M.Sc. Chemie",
        email: "doris.kunz@uni-tuebingen.de",
        phone: "+49 7071 29-72063",
        room: "Raum A 8A32",
        for: ["master"],
      },
      {
        name: "Dr. Sarah Maier",
        role: "Lehramt B.Ed. & M.Ed. Chemie",
        email: "s.maier@uni-tuebingen.de",
        phone: "+49 7071 29-76240",
        room: "Raum 11A37",
        for: ["teaching"],
      },
    ],
    web: `${CHEM}/lehre/studienberatung/`,
    source: { url: `${CHEM}/lehre/studienberatung/`, checked: CHECKED },
  },
  {
    id: "chemie-pruefungsamt",
    department: "chemie",
    name: "Prüfungsamt Chemie (ZPA)",
    about: "Prüfungen, Atteste und Abschlussarbeiten",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Melanie Ehrmann",
        role: "B.Sc. & M.Sc. Chemie",
        email: "pruefungsamt.chemie@uni-tuebingen.de",
        phone: "+49 7071 29-72435",
        room: "Raum 1.17",
        for: ["bachelor", "master"],
      },
      {
        name: "Tanja Mader",
        role: "B.Ed. & M.Ed. Chemie",
        email: "pruefungsamt.lehramt@mnf.uni-tuebingen.de",
        phone: "+49 7071 29-76167",
        room: "Raum 1.15",
        for: ["teaching"],
      },
    ],
    web: `${CHEM}/lehre/pruefungen/pruefungsamt/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
  },
  {
    id: "chemie-fachschaft",
    department: "chemie",
    name: "Fachschaft Chemie",
    about: "Studierendenvertretung Chemie, Sitzung 14-täglich Mi 18:15 (Hörsaalzentrum, Raum 7E02)",
    address: tuebingen("Auf der Morgenstelle 18", "72076"),
    hours: [],
    email: "fschemie@uni-tuebingen.de",
    web: `${CHEM}/lehre/fachschaft-chemie/`,
    source: { url: `${CHEM}/lehre/fachschaft-chemie/fachschaftssitzungen/`, checked: CHECKED },
  },
  {
    id: "chemie-auslandsbuero",
    department: "chemie",
    name: "Auslandsstudium & Erasmus+ Chemie",
    about: "Beratung Auslandsstudium und Erasmus+",
    address: tuebingen("Auf der Morgenstelle 18", "72076"),
    hours: [],
    people: [
      {
        name: "Dr. Jochen Neumaier",
        role: "Auslandsstudium",
        email: "jochen.neumaier@uni-tuebingen.de",
        phone: "+49 7071 29-76251",
      },
      {
        name: "Prof. Dr. Stephanie Grond",
        role: "Erasmus-Beauftragte",
        email: "stephanie.grond@uni-tuebingen.de",
        phone: "+49 7071 29-72060",
        room: "Raum 10A34",
      },
    ],
    email: "jochen.neumaier@uni-tuebingen.de",
    web: `${CHEM}/lehre/waehrend-des-studiums/auslandsstudium/`,
    source: { url: `${CHEM}/lehre/waehrend-des-studiums/auslandsstudium/`, checked: CHECKED },
  },

  // ── Mathematik ─────────────────────────────────────────────────────────────
  {
    id: "mathematik-mmp-studienfachberatung",
    department: "mathematik",
    programmes: ["msc-mathematical-physics"],
    name: "Mathematical Physics",
    about: "Koordination des Studiengangs; Modulwahl mit der eigenen Mentorin oder dem eigenen Mentor",
    address: tuebingen("Auf der Morgenstelle 10", "72076"),
    hours: [{ kind: "mail", slots: [] }],
    people: [
      { name: "Prof. Marius Lemm", role: "Koordination, Mathematik", email: "mmp@math.uni-tuebingen.de" },
      { name: "Prof. Roland Roth", role: "Koordination, Physik", email: "mmp@math.uni-tuebingen.de" },
    ],
    email: "mmp@math.uni-tuebingen.de",
    web: "https://www.math.uni-tuebingen.de/en/mmp",
    source: { url: "https://www.math.uni-tuebingen.de/en/mmp", checked: "2027-01-01" },
  },
  {
    id: "mathematik-studienfachberatung",
    department: "mathematik",
    name: "Fachberatungszentrum Mathematik (FBZ)",
    about: "Beratung zu Studiengängen, Studienorganisation und Erasmus+",
    address: tuebingen("Auf der Morgenstelle 10", "72076"),
    room: "Raum C3P03",
    hours: [{ kind: "walkIn", slots: slots([4], "12:45", "13:45"), room: "Raum C3P03", online: true }],
    people: [
      {
        name: "Prof. Dr. Thomas Markwig & Prof. Dr. Walther Paravicini",
        role: "Studienfachberatung",
        email: "studienfachberater@math.uni-tuebingen.de",
      },
    ],
    email: "fbz@math.uni-tuebingen.de",
    phone: "+49 7071 29-78585",
    web: `${MATH}/hilfe-beratung/fachberatungszentrum-mathematik/`,
    source: { url: `${MATH}/hilfe-beratung/fachberatungszentrum-mathematik/`, checked: CHECKED },
  },
  {
    id: "mathematik-pruefungsamt",
    department: "mathematik",
    name: "Prüfungsamt Mathematik (ZPA)",
    about: "Zuständig für alle Mathematik-Studiengänge und Mathematical Physics",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Sandra Grahl",
        role: "Mathematik, Mathematical Physics",
        email: "pruefungsamt.mathematik-physik@uni-tuebingen.de",
        phone: "+49 7071 29-76168",
        room: "Raum 1.01b",
      },
    ],
    email: "pruefungsamt.mathematik-physik@uni-tuebingen.de",
    phone: "+49 7071 29-76168",
    web: `${MATH}/studierende/pruefungswesen/pruefungsamt/`,
    source: { url: `${MATH}/studierende/pruefungswesen/pruefungsamt/`, checked: CHECKED },
  },
  {
    id: "mathematik-fachschaft",
    department: "mathematik",
    name: "Fachschaft Mathematik",
    about: "Studierendenvertretung am Fachbereich Mathematik",
    address: tuebingen("Auf der Morgenstelle 10", "72076"),
    hours: [],
    web: `${MATH}/hilfe-beratung/`,
    source: { url: `${MATH}/hilfe-beratung/`, checked: CHECKED },
  },
  {
    id: "mathematik-auslandsbuero",
    department: "mathematik",
    name: "Erasmus+ Mathematik",
    about: "Beratung über das FBZ & Erasmus-Beauftragter",
    address: tuebingen("Auf der Morgenstelle 10", "72076"),
    room: "Raum C3P03",
    hours: [{ kind: "walkIn", slots: slots([4], "12:45", "13:45"), room: "Raum C3P03", online: true }],
    people: [
      {
        name: "Prof. Dr. Daniele Agostini",
        role: "Erasmus-Beauftragter",
        email: "daniele.agostini@uni-tuebingen.de",
      },
    ],
    email: "erasmus@math.uni-tuebingen.de",
    web: `${MATH}/studierende/auslandsstudium/`,
    source: { url: `${MATH}/studierende/auslandsstudium/`, checked: CHECKED },
  },
];
