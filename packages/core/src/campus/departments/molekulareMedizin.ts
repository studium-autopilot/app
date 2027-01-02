/**
 * Contacts, pages and the building of Molekulare Medizin (B.Sc. and M.Sc.) and of the M.Sc. Biomedical Technologies, which the
 * Medizinische Fakultät's Bereich Studium und Lehre looks after from the same floor of Silcherstraße 5.
 */
import type { Contact, Place, Portal } from "../types";
import { MAPS, slots } from "./helpers";
import { COURSE, MED_FACULTY, READ, SILCHERSTRASSE_5, TEAM, building, page } from "./medicalFaculty";

const BSC = `${MED_FACULTY}/studiengaenge/molekulare-medizin`;
const MSC = `${MED_FACULTY}/studiengaenge/molecular-medicine-master`;
const BMT = `${MED_FACULTY}/studiengaenge/biomedical-technologies`;
const ABROAD = `${MED_FACULTY}/international/aus-tuebingen-in-die-welt`;
const MOLMED_COUNCIL = "https://www.molmed-tuebingen.de/fachschaft/";
const MEDTECH_COUNCIL = "https://www.fs-medtech.de";

const LEBHERZ = {
  name: "Dr. Elena Lebherz",
  email: "elena.lebherz@med.uni-tuebingen.de",
  phone: "+49 7071 29-73676",
} as const;

export const MOLEKULARE_MEDIZIN_CONTACTS: readonly Contact[] = [
  {
    id: "molekulare-medizin-studienfachberatung",
    department: "molekulare-medizin",
    name: "Studienfachberatung Molekulare Medizin",
    about: "Studienverlauf, Module und Anerkennung, B.Sc. und M.Sc.",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.108",
    hours: [{ kind: "appointment", slots: [] }],
    people: [
      {
        name: "Dr. Konstanze Muschko",
        role: "Studienfachberatung",
        email: "konstanze.muschko@med.uni-tuebingen.de",
        phone: "+49 7071 29-73682",
      },
    ],
    email: "konstanze.muschko@med.uni-tuebingen.de",
    phone: "+49 7071 29-73682",
    web: TEAM.url,
    source: TEAM,
  },
  {
    id: "molekulare-medizin-pruefungsamt",
    department: "molekulare-medizin",
    name: "Prüfungsamt Molekulare Medizin",
    about: "Prüfungen, Atteste, Abschlussarbeiten",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.108",
    hours: [],
    people: [{ name: "Maike Gernhöfer", phone: "+49 7071 29-77932" }],
    email: "exam.molmed@med.uni-tuebingen.de",
    phone: "+49 7071 29-77932",
    web: TEAM.url,
    source: TEAM,
  },
  {
    id: "molekulare-medizin-auslandsbuero",
    department: "molekulare-medizin",
    for: ["bachelor"],
    name: "Auslandsjahr Molekulare Medizin",
    about: "Planung des 5. und 6. Semesters, Erasmus-Bewerbung bis 30. November",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.109",
    hours: [],
    people: [{ ...LEBHERZ, role: "Auslandskoordination" }],
    email: LEBHERZ.email,
    phone: LEBHERZ.phone,
    web: ABROAD,
    source: TEAM,
  },
  {
    id: "molekulare-medizin-master-auslandsbuero",
    department: "molekulare-medizin",
    for: ["master"],
    name: "Ausland: Erasmus und CIVIS",
    about: "Austauschplätze im Master, Bewerbung bis 31. Januar",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.109",
    hours: [],
    people: [{ ...LEBHERZ, role: "Auslandskoordination" }],
    email: LEBHERZ.email,
    phone: LEBHERZ.phone,
    web: MSC,
    source: { url: MSC, checked: READ },
  },
  {
    // The Fachschaft's pages name no room, no mail and no meeting.
    id: "molekulare-medizin-fachschaft",
    department: "molekulare-medizin",
    name: "Fachschaft Molekulare Medizin",
    about: "Vertretung und Hilfe von Studierenden, auch zum Auslandsjahr",
    hours: [],
    web: MOLMED_COUNCIL,
    source: { url: MOLMED_COUNCIL, checked: READ },
  },
  {
    id: "biomedical-technologies-studienfachberatung",
    department: "biomedical-technologies",
    name: "Studienfachberatung Biomedical Technologies",
    about: "Studienverlauf, Specialization Areas, praktische Phasen",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.109",
    hours: [],
    people: [{ ...LEBHERZ, role: "Academic Advisor" }],
    email: "medizintechnik@med.uni-tuebingen.de",
    phone: LEBHERZ.phone,
    web: BMT,
    source: { url: BMT, checked: READ },
  },
  {
    id: "biomedical-technologies-pruefungsamt",
    department: "biomedical-technologies",
    name: "Prüfungsamt Biomedical Technologies",
    about: "Prüfungen, Atteste, Abschlussarbeiten",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.107",
    hours: [
      { kind: "office", slots: [...slots([1, 2], "14:00", "16:00"), ...slots([4], "09:00", "11:00")] },
      { kind: "appointment", slots: [] },
    ],
    people: [{ name: "Ulricke King", phone: "+49 7071 29-77542" }],
    email: "exam.medtech@med.uni-tuebingen.de",
    phone: "+49 7071 29-77542",
    web: TEAM.url,
    source: TEAM,
  },
  {
    id: "biomedical-technologies-auslandsbuero",
    department: "biomedical-technologies",
    name: "Ausland: Erasmus und CIVIS",
    about: "Austausch im 3. Semester, Bewerbung bis 31. Januar",
    address: SILCHERSTRASSE_5,
    room: "Raum 5.109",
    hours: [],
    people: [{ ...LEBHERZ, role: "Auslandskoordination" }],
    email: LEBHERZ.email,
    phone: LEBHERZ.phone,
    web: BMT,
    source: { url: BMT, checked: READ },
  },
  {
    id: "biomedical-technologies-fachschaft",
    department: "biomedical-technologies",
    name: "Fachschaft Medizintechnik (IFS MedTech)",
    about: "Vertretung, Lerninsel und Bücherverleih, auch für Biomedical Technologies. Treffen in der Vorlesungszeit",
    address: SILCHERSTRASSE_5,
    room: "Lerninsel",
    hours: [{ kind: "meeting", slots: slots([2], "19:30") }],
    email: "info@fs-medtech.de",
    web: MEDTECH_COUNCIL,
    source: { url: MEDTECH_COUNCIL, checked: READ },
  },
];

export const MOLEKULARE_MEDIZIN_LINKS: readonly Portal[] = [
  page(
    "molekulare-medizin",
    "bachelor-studium",
    "B.Sc. Molekulare Medizin",
    "Studienaufbau, Auslandsjahr, Erasmus-Bewerbung",
    BSC,
    ["bachelor"],
  ),
  page(
    "molekulare-medizin",
    "ausland",
    "Auslandsjahr",
    "Was im 5. und 6. Semester zählt, Fristen und Unterlagen",
    `${ABROAD}#ausland-molekularmedizin`,
    ["bachelor"],
  ),
  page("molekulare-medizin", "aktuelles", "Aktuelles B.Sc.", "Meldungen aus dem Studiengang", `${BSC}/news`, [
    "bachelor",
  ]),
  page(
    "molekulare-medizin",
    "bachelor-ordnungen",
    "Ordnung und Modulhandbuch",
    "B.Sc. Molekulare Medizin, im Verzeichnis der Studiengänge",
    `${COURSE}/molekulare-medizin-bachelor-mono/`,
    ["bachelor"],
  ),
  page(
    "molekulare-medizin",
    "master-studium",
    "M.Sc. Molecular Medicine",
    "Laboratory Rotations, Erasmus und CIVIS (auf Englisch)",
    MSC,
    ["master"],
  ),
  page("molekulare-medizin", "master-aktuelles", "Aktuelles M.Sc.", "Meldungen aus dem Studiengang", `${MSC}/news`, [
    "master",
  ]),
  page(
    "molekulare-medizin",
    "master-ordnungen",
    "Ordnung und Modulhandbuch",
    "M.Sc. Molekulare Medizin, im Verzeichnis der Studiengänge",
    `${COURSE}/molekulare-medizin-master/`,
    ["master"],
  ),
  page(
    "biomedical-technologies",
    "studium",
    "M.Sc. Biomedical Technologies",
    "Studienaufbau, Praktika, Ausland (auf Englisch)",
    BMT,
  ),
  page("biomedical-technologies", "aktuelles", "Aktuelles", "Meldungen aus dem Studiengang", `${BMT}/news`),
  page(
    "biomedical-technologies",
    "ordnungen",
    "Ordnung und Modulhandbuch",
    "Im Verzeichnis der Studiengänge",
    `${COURSE}/biomedical-technologies-master/`,
  ),
];

const SILCHER_MAP = `${MAPS}/karte-b-wilhelmstrasse-talkliniken/silcherstrasse-5/`;

export const MOLEKULARE_MEDIZIN_PLACES: readonly Place[] = [
  building(
    "molekulare-medizin",
    "silcherstrasse-5",
    "Silcherstraße 5",
    "Studienfachberatung, Prüfungsamt und Auslandskoordination, Räume 5.108 und 5.109",
    SILCHERSTRASSE_5,
    SILCHER_MAP,
  ),
  building(
    "biomedical-technologies",
    "silcherstrasse-5",
    "Silcherstraße 5",
    "Studienfachberatung und Prüfungsamt, Räume 5.107 und 5.109, Lerninsel der Fachschaft",
    SILCHERSTRASSE_5,
    SILCHER_MAP,
  ),
];
