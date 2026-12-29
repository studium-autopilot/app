/**
 * Whom a student of the Staatsexamen Rechtswissenschaft turns to: the Studienfachberatung and the faculty's Prüfungsamt with what
 * they do for this degree, and the Landesjustizprüfungsamt, which alone answers for the Staatsprüfung. Fachschaft and Erasmus are
 * every Jura student's (`wisoTheolJuraContacts.ts`).
 */
import type { Contact } from "../types";
import { LJPA, slots } from "./helpers";
import { WISO_THEOL_JURA_CONTACTS } from "./wisoTheolJuraContacts";

const CHECKED_LJPA = "2026-12-29";

/** The same office, rooms and hours as a Nebenfach student's, with what it does for the Staatsexamen. */
const forStateExam = (id: string, about: string): readonly Contact[] =>
  WISO_THEOL_JURA_CONTACTS.filter((contact) => contact.id === id).map((contact) => ({
    ...contact,
    id: id.replace("jura-", "jura-staatsexamen-"),
    for: ["stateExam"],
    about,
  }));

export const JURA_STATE_EXAM_CONTACTS: readonly Contact[] = [
  ...forStateExam(
    "jura-studienfachberatung",
    "Studienaufbau, Prüfungsrecht, Anerkennung, praktische Studienzeit, nicht bestandene Staatsprüfung",
  ),
  ...forStateExam("jura-pruefungsamt", "Schwerpunkt und Universitätsprüfung: Anmeldung, Formulare, Termine"),
  {
    id: "jura-landesjustizpruefungsamt",
    department: "jura",
    for: ["stateExam"],
    name: "Landesjustizprüfungsamt",
    about: "Staatsprüfung: Anmeldung, Zulassung, Termine, Zeugnis",
    hours: [
      {
        kind: "phone",
        slots: slots([1, 2, 3, 4], "09:00", "11:30"),
        who: "Geschäftsstelle für Tübingen",
        phone: "+49 711 33501-831",
      },
    ],
    phone: "+49 711 33501-831",
    web: `${LJPA}/ansprechpartner`,
    source: { url: `${LJPA}/ansprechpartner`, checked: CHECKED_LJPA },
  },
];
