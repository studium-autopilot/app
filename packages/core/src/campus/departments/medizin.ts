/**
 * Whom and what a student of the Staatsexamen Medizin or Zahnmedizin looks for: the Medizinische Fakultät's Bereich Studium und
 * Lehre with the people of each part of the studies, the Landesprüfungsamt, which alone decides on the state exams, and the
 * Fachschaft (the pages and portals: `medizinPages.ts`). Most of it is shared by both programmes; a few entries are one's own.
 */
import type { Contact, OfficeHours } from "../types";
import { slots, tuebingen } from "./helpers";

export const CHECKED = "2027-01-01";
export const FACULTY = "https://www.medizin.uni-tuebingen.de/de/medizinische-fakultaet/studium-und-lehre";
const CONTACT = `${FACULTY}/kontakt`;
export const HM = `${FACULTY}/studiengaenge/humanmedizin`;
export const ZM = `${FACULTY}/studiengaenge/zahnmedizin`;
export const RP = "https://rp.baden-wuerttemberg.de/themen/bildung/ausbildung";
export const FACHSCHAFT = "https://fachschaftmedizin.de/kontakt/";

const FS_ZM = "https://fs-zahnmedizin-tue.de";

export const OFFICE = tuebingen("Geissweg 5/1", "72076");
const BY_APPOINTMENT: readonly OfficeHours[] = [{ kind: "appointment", slots: [] }];
export const source = { url: CONTACT, checked: CHECKED };

const INFODESK: Omit<Contact, "id" | "department"> = {
  name: "Infodesk Studium und Lehre",
  about: "Erste Adresse für alle Fragen zum Studium",
  address: OFFICE,
  hours: [
    { kind: "walkIn", slots: [...slots([2], "10:30", "12:00"), ...slots([4], "14:00", "15:30")] },
    {
      kind: "phone",
      slots: [...slots([2, 3, 4, 5], "09:00", "12:00"), ...slots([1, 2, 3, 4], "14:00", "15:30")],
      phone: "+49 7071 29-73664",
    },
  ],
  email: "studienorganisation.mz@med.uni-tuebingen.de",
  phone: "+49 7071 29-73664",
  web: CONTACT,
  source,
};

const DENTISTRY_OFFICE = `${RP}/ausbildung-zahnarzt/seiten/ansprechpartner/`;
const STATE_OFFICE: Omit<Contact, "id" | "department"> = {
  name: "Landesprüfungsamt",
  about: "Staatsprüfungen: Antrag, Zulassung, Nachteilsausgleich, Rücktritt, Zeugnis. Unterlagen nur per Post",
  hours: [{ kind: "mail", slots: [] }],
  email: "landespruefungsamt@rps.bwl.de",
  phone: "+49 711 904-39213",
  web: `${RP}/ausbildung-medizin/seiten/ansprechpartner/`,
  source: { url: `${RP}/ausbildung-medizin/seiten/ansprechpartner/`, checked: CHECKED },
};

export const MEDIZIN_CONTACTS: readonly Contact[] = [
  { id: "medizin-infodesk", department: "medizin", ...INFODESK },
  {
    id: "medizin-vorklinik-studienfachberatung",
    department: "medizin",
    name: "Studienfachberatung Vorklinik",
    about: "1. bis 4. Fachsemester: Kurse, Nachweise, Studienverlauf",
    address: OFFICE,
    room: "Raum 3",
    hours: BY_APPOINTMENT,
    people: [{ name: "Dr. Patricia Goldberg", phone: "+49 7071 29-73687", room: "Raum 3" }],
    email: "vorklinik.humanmedizin@med.uni-tuebingen.de",
    phone: "+49 7071 29-73687",
    web: CONTACT,
    source,
  },
  {
    id: "medizin-klinik-studienfachberatung",
    department: "medizin",
    name: "Studienfachberatung Klinik",
    about: "5. bis 10. Fachsemester: Kurse, Nachweise, Sondereinteilung",
    address: OFFICE,
    hours: BY_APPOINTMENT,
    people: [{ name: "Dr. Vanessa Nagel", phone: "+49 7071 29-73493", room: "Raum 2 oder 3" }],
    email: "studienabschnitt.klinik@med.uni-tuebingen.de",
    phone: "+49 7071 29-73493",
    web: CONTACT,
    source,
  },
  {
    id: "medizin-pj",
    department: "medizin",
    name: "Praktisches Jahr",
    about: "Registrierung, Plätze, Tertiale im Ausland",
    address: OFFICE,
    room: "Raum 4",
    hours: BY_APPOINTMENT,
    people: [{ name: "Doris Klee", phone: "+49 7071 29-73678", room: "Raum 4" }],
    email: "pj-medizin@med.uni-tuebingen.de",
    phone: "+49 7071 29-73678",
    web: `${HM}/pj`,
    source,
  },
  {
    id: "medizin-pruefungsamt",
    department: "medizin",
    name: "Prüfungsamt Medizin",
    about: "Prüfungen der Fakultät, Anerkennung, Nachteilsausgleich, Bescheinigungen für die Staatsprüfung",
    address: OFFICE,
    hours: BY_APPOINTMENT,
    people: [
      {
        name: "Dr. Daniela Mohr",
        role: "Nachteilsausgleich, zentrale Prüfungen",
        phone: "+49 7071 29-73634",
        room: "Raum 1",
      },
      { name: "Patricia Scheel", role: "Staatsexamina", phone: "+49 7071 29-77925", room: "Raum 4" },
      { name: "Anja Härle", role: "Anerkennung, Leistungsübersichten", phone: "+49 7071 29-77993", room: "Raum 8" },
    ],
    email: "pruefungsamt.medizin@med.uni-tuebingen.de",
    web: `${HM}/pruefungsamt_hm-zm`,
    source: { url: `${HM}/pruefungsamt_hm-zm`, checked: CHECKED },
  },
  {
    id: "medizin-auslandsbuero",
    department: "medizin",
    name: "Auslandsaufenthalte Medizin",
    about: "Semester an einer Partneruniversität, Bewerbung über ILIAS, Anrechnung",
    address: OFFICE,
    room: "Raum 1",
    hours: BY_APPOINTMENT,
    people: [{ name: "Dr. Martina Ebi", phone: "+49 7071 29-76485", room: "Raum 1" }],
    email: "martina.ebi@med.uni-tuebingen.de",
    phone: "+49 7071 29-76485",
    web: `${FACULTY}/international/aus-tuebingen-in-die-welt`,
    source: { url: `${FACULTY}/international/aus-tuebingen-in-die-welt`, checked: "2027-01-02" },
  },
  { id: "medizin-landespruefungsamt", department: "medizin", ...STATE_OFFICE },
  {
    id: "medizin-fachschaft",
    department: "medizin",
    name: "Fachschaft Medizin",
    about: "Ersti-Betreuung, Altklausuren, Vertretung in den Gremien",
    address: tuebingen("Elfriede-Aulhorn-Straße 10", "72076"),
    room: "Gebäude 650 (TIME)",
    hours: [{ kind: "mail", slots: [] }],
    email: "info@fachschaftmedizin.de",
    web: FACHSCHAFT,
    source: { url: FACHSCHAFT, checked: CHECKED },
  },
  { id: "zahnmedizin-infodesk", department: "zahnmedizin", ...INFODESK },
  {
    id: "zahnmedizin-studienfachberatung",
    department: "zahnmedizin",
    name: "Studienfachberatung Zahnmedizin",
    about: "Kurse, Nachweise, Studienverlauf",
    address: OFFICE,
    room: "Raum 2",
    hours: BY_APPOINTMENT,
    people: [
      { name: "Dr. Erika Vögele", role: "Studienfachberatung", phone: "+49 7071 29-77913", room: "Raum 2" },
      { name: "Denise Ipek", role: "Vorklinik, Präklinik", phone: "+49 7071 29-77607", room: "Raum 2" },
      {
        name: "Sibylle Fischer",
        role: "Klinik, betriebsärztliche Vorsorge",
        phone: "+49 7071 29-72047",
        room: "Raum 2",
      },
    ],
    email: "studium.zahnmedizin@med.uni-tuebingen.de",
    phone: "+49 7071 29-77913",
    web: CONTACT,
    source,
  },
  {
    id: "zahnmedizin-pruefungsamt",
    department: "zahnmedizin",
    name: "Prüfungsamt Zahnmedizin",
    about: "Prüfungen der Fakultät, Anerkennung, Nachteilsausgleich, Bescheinigungen für die Staatsprüfung",
    address: OFFICE,
    hours: BY_APPOINTMENT,
    people: [
      {
        name: "Patricia Scheel",
        role: "Staatsexamina, Nachteilsausgleich",
        phone: "+49 7071 29-77925",
        room: "Raum 4",
      },
      { name: "Carmen Klotz", role: "Staatsexamina, Leistungsübersichten", phone: "+49 7071 29-80955", room: "Raum 8" },
    ],
    email: "pruefungsamt.zahnmedizin@med.uni-tuebingen.de",
    web: `${HM}/pruefungsamt_hm-zm`,
    source: { url: `${HM}/pruefungsamt_hm-zm`, checked: CHECKED },
  },
  {
    id: "zahnmedizin-landespruefungsamt",
    department: "zahnmedizin",
    ...STATE_OFFICE,
    people: [{ name: "Annika Haake", phone: "+49 711 904-39229" }],
    phone: "+49 711 904-39229",
    web: DENTISTRY_OFFICE,
    source: { url: DENTISTRY_OFFICE, checked: "2027-01-02" },
  },
  {
    id: "zahnmedizin-fachschaft",
    department: "zahnmedizin",
    name: "Fachschaft Zahnmedizin",
    about: "Erstitage, Shop, Veranstaltungen",
    address: tuebingen("Osianderstraße 2–8", "72076"),
    hours: [{ kind: "walkIn", slots: slots([2], "12:15", "12:45"), who: "Shop" }],
    email: "fachschaft@zahnmedizin.uni-tuebingen.de",
    web: `${FS_ZM}/`,
    source: { url: `${FS_ZM}/kontakt/`, checked: CHECKED },
  },
];
