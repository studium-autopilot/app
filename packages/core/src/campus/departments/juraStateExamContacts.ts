/**
 * Whom a student of the Staatsexamen Rechtswissenschaft turns to: the Studienfachberatung and the faculty's Prüfungsamt with what
 * they do for this degree, and the Landesjustizprüfungsamt, which alone answers for the Staatsprüfung. The Fachschaft
 * leads to the building of its Sprechstunde: its page prints the faculty's postal address and the rooms apart. Erasmus is every
 * Jura student's (`wisoTheolJuraContacts.ts`).
 */
import type { Contact } from "../types";
import { LJPA, slots, tuebingen } from "./helpers";
import { WISO_THEOL_JURA_CONTACTS } from "./wisoTheolJuraContacts";

const CHECKED_LJPA = "2026-12-29";

/** The same office, rooms and hours as a Nebenfach student's, with what differs for the Staatsexamen. */
const forStateExam = (id: string, differs: Partial<Contact>): readonly Contact[] =>
  WISO_THEOL_JURA_CONTACTS.filter((contact) => contact.id === id).map((contact) => ({
    ...contact,
    id: id.replace("jura-", "jura-staatsexamen-"),
    for: ["stateExam"],
    ...differs,
  }));

export const JURA_STATE_EXAM_CONTACTS: readonly Contact[] = [
  ...forStateExam("jura-studienfachberatung", {
    about: "Studienaufbau, Prüfungsrecht, Anerkennung, praktische Studienzeit, nicht bestandene Staatsprüfung",
  }),
  ...forStateExam("jura-pruefungsamt", {
    about: "Schwerpunkt und Universitätsprüfung: Anmeldung, Formulare, Termine",
  }),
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
  ...forStateExam("jura-fachschaft", { address: tuebingen("Gmelinstraße 6", "72076") }),
];
