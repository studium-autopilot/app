/**
 * What only a student of the Kirchlicher Abschluss or the Diplom in Evangelische Theologie looks for, beside the faculty's entries
 * (`wisoTheolJuraContacts.ts`): the Geschäftsstelle Examen, which alone registers the Zwischenprüfung and the final exam, the
 * Prüfungsamt's part for them, and the church office for the ministry.
 */
import type { Contact, Place, Portal } from "../types";
import { EVTHEOL, tuebingen, ZPA, ZPA_COUNTER_HOURS, ZPA_WISO } from "./helpers";

const CHECKED = "2027-01-02";
const EXAMS = "https://www.evstift.de/studienbegleitung/geschaeftsstelle-examen";
const CHURCH = "https://www.elk-wue.de/wir/oberkirchenrat/dezernat-3-ausbildung-und-pfarrdienst/";
const source = (url: string) => ({ url, checked: CHECKED });
const only = { department: "evtheol", for: ["theology"] } as const;
const STIFT = tuebingen("Klosterberg 2", "72070");

export const EVTHEOL_KIRCHE_CONTACTS: readonly Contact[] = [
  {
    ...only,
    id: "evtheol-examen-pruefungsamt",
    name: "Geschäftsstelle Examen",
    about: "Zwischenprüfung und Examen: Anmeldung, vorgezogene Prüfungen, Krankheit. Melde dich vor einem Besuch",
    address: STIFT,
    room: "Evangelisches Stift, 1. Stock",
    hours: [{ kind: "mail", slots: [] }],
    people: [
      { name: "Dr. Rittberger-Klas", role: "Geschäftsführung" },
      { name: "Florian Tränkle", role: "Sekretariat" },
    ],
    email: "examen@evstift.de",
    phone: "+49 7071 561-189",
    web: EXAMS,
    source: source(EXAMS),
  },
  {
    ...only,
    id: "evtheol-modulpruefungen",
    name: "Prüfungsamt Theologien (ZPA)",
    about: "Modulprüfungen in Alma: fehlende oder falsche Einträge",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [{ name: "Elisabeth Dietz" }],
    email: "pa-theologien@uni-tuebingen.de",
    web: `${ZPA_WISO}/theologien/`,
    source: { url: `${ZPA}/kontakt/`, checked: CHECKED },
  },
  {
    ...only,
    id: "evtheol-oberkirchenrat",
    name: "Oberkirchenrat, Dezernat 3",
    about: "Weg ins Pfarramt in Württemberg, Liste der Theologiestudierenden",
    hours: [],
    web: CHURCH,
    source: source(`${EVTHEOL}/fakultaet/dekanat/faqs-und-informationen-fuer-studierende/`),
  },
];

const link = (suffix: string, name: string, about: string, url: string): Portal => ({
  ...only,
  id: `evtheol-${suffix}`,
  name,
  about,
  url,
  source: source(url),
});

export const EVTHEOL_KIRCHE_LINKS: readonly Portal[] = [
  link(
    "sprachkurse",
    "Sprachkurse",
    "Latein, Griechisch und Hebräisch für die Zwischenprüfung",
    `${EVTHEOL}/studium/semester-und-studienplanung/sprachkurse/`,
  ),
  link("examen-pruefungstermine", "Zwischenprüfung & Examen", "Anmeldetage und Themen (Geschäftsstelle Examen)", EXAMS),
];

export const EVTHEOL_KIRCHE_PLACES: readonly Place[] = [
  {
    ...only,
    id: "evtheol-stift",
    name: "Evangelisches Stift",
    about: "Geschäftsstelle Examen im 1. Stock",
    address: STIFT,
    source: source(EXAMS),
  },
];
