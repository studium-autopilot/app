/**
 * Contacts for the programmes of the Hector-Institut für Empirische Bildungsforschung, and for the M.Sc. Schulpsychologie at the
 * Fachbereich Psychologie. Read on the university's pages on 02.01.2027.
 */
import type { Contact } from "../types";
import { EBPP_BSC, EBPP_MSC, HIB, PSY, READ, SCHULMANAGEMENT, SCHULPSYCHOLOGIE } from "./educationPages";
import { slots, tuebingen, ZPA_COUNTER_HOURS, ZPA_WISO } from "./helpers";

/** The Zentrales Prüfungsamt's page that says who looks after which programme. */
const ZPA_STAFF = "https://uni-tuebingen.de/de/129093";
const PSY_PRUEFUNGSAMT = `${PSY}/fachbereich/gremien/pruefungsamt-psychologie/`;
const PSY_SCHULE = `${PSY}/arbeitsbereiche/schulpsychologie/studium/`;
const EUROPASTRASSE = tuebingen("Europastraße 6", "72072");

export const HECTOR_INSTITUT_CONTACTS: readonly Contact[] = [
  // ── Hector-Institut für Empirische Bildungsforschung ───────────────────────
  {
    id: "hector-institut-bachelor-studienfachberatung",
    department: "hector-institut",
    programmes: EBPP_BSC,
    name: "Studienfachberatung B.Sc. EBPP",
    about: "Studienverlauf, Anrechnung und Fragen zum Studium",
    address: EUROPASTRASSE,
    // The adviser's page asks for mail only ("bitte ausschließlich per Mail"), so no number for them here.
    hours: [{ kind: "mail", slots: [] }],
    people: [
      { name: "Dr. Hannah Deininger", role: "Studienfachberatung", email: "bachelor-ebpp@hib.uni-tuebingen.de" },
      {
        name: "Dr. Lisa Zachrich",
        role: "Vertretung",
        email: "teaching@hib.uni-tuebingen.de",
        phone: "+49 7071 29-74130",
        room: "Raum 201",
      },
    ],
    email: "bachelor-ebpp@hib.uni-tuebingen.de",
    web: `${HIB}/studium/bachelor-ebpp/`,
    source: { url: `${HIB}/studium/bachelor-ebpp/`, checked: READ },
  },
  {
    id: "hector-institut-master-studienfachberatung",
    department: "hector-institut",
    programmes: EBPP_MSC,
    name: "Studienfachberatung M.Sc. EBPP",
    about: "Studienverlauf, Anrechnung und Fragen zum Studium",
    address: EUROPASTRASSE,
    hours: [{ kind: "appointment", slots: [], room: "Raum 403", who: "Dr. Florian Berens" }],
    people: [
      {
        name: "Dr. Florian Berens",
        role: "Studienfachberatung",
        email: "master-ebpp@hib.uni-tuebingen.de",
        phone: "+49 7071 29-76568",
        room: "Raum 403",
      },
      {
        name: "Dr. Stephanie Rösch",
        role: "Vertretung",
        email: "teaching@hib.uni-tuebingen.de",
        phone: "+49 7071 29-74130",
        room: "Raum 201",
      },
    ],
    email: "master-ebpp@hib.uni-tuebingen.de",
    web: `${HIB}/studium/master-ebpp/`,
    source: { url: `${HIB}/studium/master-ebpp/`, checked: READ },
  },
  {
    id: "hector-institut-schulmanagement-studienfachberatung",
    department: "hector-institut",
    programmes: SCHULMANAGEMENT,
    name: "Studienkoordination Schulmanagement",
    about: "Ablauf, Präsenzwochenenden, Wahlbereich und Anrechnung",
    address: EUROPASTRASSE,
    room: "Raum 201",
    hours: [{ kind: "appointment", slots: slots([2], "15:00", "17:00"), room: "Raum 201", who: "Julia Stahl" }],
    people: [
      {
        name: "Julia Stahl",
        role: "Studienkoordination",
        email: "schulmanagement@hib.uni-tuebingen.de",
        phone: "+49 7071 29-76526",
        room: "Raum 201",
      },
      { name: "Prof. Dr. Ulrich Trautwein", role: "Leitung des Studiengangs" },
    ],
    email: "schulmanagement@hib.uni-tuebingen.de",
    phone: "+49 7071 29-76526",
    web: `${HIB}/studium/master-schulmanagement/`,
    source: { url: `${HIB}/studium/master-schulmanagement/`, checked: READ },
  },
  {
    id: "hector-institut-pruefungsamt",
    department: "hector-institut",
    name: "Prüfungsamt (ZPA)",
    about: "Prüfungsanmeldung, Verbuchung, Zeugnis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Weronika Jagiela",
        role: "B.Sc. und M.Sc. EBPP, Schulmanagement",
        email: "pa-ezw@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-74242",
        room: "Raum 1.31",
      },
    ],
    email: "pa-ezw@wiso.uni-tuebingen.de",
    phone: "+49 7071 29-74242",
    web: `${ZPA_WISO}/fachbereich-sozialwissenschaften/erziehungswissenschaft/`,
    source: { url: ZPA_STAFF, checked: READ },
  },
  {
    id: "hector-institut-fachschaft",
    department: "hector-institut",
    programmes: [...EBPP_BSC, ...EBPP_MSC],
    name: "Fachschaft EBPP",
    about: "Vertretung der Studierenden; Sitzungstermine auf der Seite",
    address: EUROPASTRASSE,
    // Its page still gives the meeting of the SoSe 2025, so no hours.
    hours: [],
    email: "fachschaft@hib.uni-tuebingen.de",
    web: `${HIB}/studium/fachschaft-ebpp/`,
    source: { url: `${HIB}/studium/fachschaft-ebpp/`, checked: READ },
  },
  {
    id: "hector-institut-auslandsbuero",
    department: "hector-institut",
    programmes: [...EBPP_BSC, ...EBPP_MSC],
    name: "Auslandsstudium am Hector-Institut",
    about: "Beratung zu Auslandssemestern; Infoveranstaltung jeden Herbst",
    address: EUROPASTRASSE,
    hours: [{ kind: "mail", slots: [] }],
    email: "international@hib.uni-tuebingen.de",
    web: `${HIB}/studium/master-ebpp/studieren-im-ausland/`,
    source: { url: `${HIB}/studium/master-ebpp/studieren-im-ausland/`, checked: READ },
  },

  // ── Psychologie: M.Sc. Schulpsychologie ────────────────────────────────────
  {
    id: "psychologie-schulpsychologie-arbeitsbereich",
    department: "psychologie",
    programmes: SCHULPSYCHOLOGIE,
    name: "Arbeitsbereich Schulpsychologie",
    about: "Fragen zum Inhalt des Masters Schulpsychologie",
    address: tuebingen("Liebermeisterstraße 6", "72076"),
    hours: [{ kind: "mail", slots: [] }],
    people: [{ name: "Prof. Dr. Caterina Gawrilow", role: "Leitung", room: "Raum 005" }],
    email: "schulpsychologie@psycho.uni-tuebingen.de",
    phone: "+49 7071 29-75595",
    web: PSY_SCHULE,
    source: { url: PSY_SCHULE, checked: READ },
  },
  {
    id: "psychologie-schulpsychologie-pruefungsamt",
    department: "psychologie",
    programmes: SCHULPSYCHOLOGIE,
    name: "Prüfungsamt Schulpsychologie (ZPA)",
    about: "Prüfungsanmeldung, Atteste, Anerkennungen und Abschlussarbeiten",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Claudia Döring",
        role: "M.Sc. Schulpsychologie",
        email: "pruefungsamt.psychologie@uni-tuebingen.de",
        phone: "+49 7071 29-77349",
        room: "Raum 1.31",
      },
    ],
    email: "pruefungsamt.psychologie@uni-tuebingen.de",
    phone: "+49 7071 29-77349",
    web: PSY_PRUEFUNGSAMT,
    source: { url: PSY_PRUEFUNGSAMT, checked: READ },
  },
];
