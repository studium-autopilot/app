/**
 * Whom a law student asks about their Schwerpunktbereich: the adviser the faculty's poster "Studienberatung in den
 * Schwerpunktbereichen" names for each ("ausschließlich an den Studienberater oder die Studienberaterin Ihres
 * Schwerpunktbereichs"). It changes each semester, so a card says which one it is from, and its page leads to the next poster.
 */
import type { Address, Contact, OfficeHours } from "../types";
import { JURA, slots, tuebingen } from "./helpers";

const POSTER = `${JURA}/studium/im-studium/schwerpunktbereiche/allgemeine-informationen-und-aktuelles/`;
const SEMESTER = "WS 2026/27";

const NEUE_AULA = tuebingen("Geschwister-Scholl-Platz");
const ALTE_PHYSIK = tuebingen("Gmelinstraße 6", "72076");
const BY_MAIL: readonly OfficeHours[] = [{ kind: "mail", slots: [] }];

function adviser(
  area: string,
  name: string,
  email: string,
  at: { address?: Address; room?: string; hours?: readonly OfficeHours[] } = {},
): [string, Contact] {
  const { hours = BY_MAIL, ...where } = at;
  return [
    area,
    {
      id: `jura-schwerpunkt-${area}`,
      department: "jura",
      for: ["stateExam"],
      name,
      about: `Studienberatung im Schwerpunktbereich ${area}, ${SEMESTER}`,
      ...where,
      hours,
      email,
      web: POSTER,
      source: { url: POSTER, checked: "2027-01-02" },
    },
  ];
}

const ADVISERS: ReadonlyMap<string, Contact> = new Map([
  adviser("1a", "Lena Widmann", "lena.widmann@uni-tuebingen.de", { address: NEUE_AULA, room: "2. OG, Raum 250" }),
  adviser("1b", "Dalia Mohei El-Din", "dalia.mohei-el-din@uni-tuebingen.de", {
    address: ALTE_PHYSIK,
    room: "Raum 215b",
  }),
  adviser("1c", "Christian Friz", "christian.friz@uni-tuebingen.de", { address: ALTE_PHYSIK, room: "Raum 206" }),
  adviser("2", "Adrian Manuel König", "adrian-manuel.koenig@uni-tuebingen.de", {
    address: NEUE_AULA,
    room: "Raum 227",
  }),
  adviser("3a", "Dr. Andreas Herrmann", "andreas.herrmann@uni-tuebingen.de", {
    address: NEUE_AULA,
    room: "Raum 245.5",
  }),
  adviser("3b", "Georg Baumann", "georg.baumann@uni-tuebingen.de", { address: NEUE_AULA, room: "Raum 245.3" }),
  adviser("3c", "Prof. Dr. Michael Droege", "sekretariat.droege@jura.uni-tuebingen.de", {
    address: NEUE_AULA,
    room: "Raum 146.3",
  }),
  adviser("4a", "Prof. Dr. Jochen von Bernstorff", "vonbernstorff@jura.uni-tuebingen.de"),
  adviser("4b", "Prof. Dr. Martin Gebauer", "martin.gebauer@uni-tuebingen.de", {
    address: NEUE_AULA,
    room: "Raum 243.8",
  }),
  adviser("5", "Prof. Dr. Barbara Remmert", "remmert@jura.uni-tuebingen.de", {
    address: NEUE_AULA,
    room: "Raum 153",
    hours: [{ kind: "office", slots: slots([3], "11:00", "12:00") }, ...BY_MAIL],
  }),
  adviser("6", "David Becker", "david.becker@uni-tuebingen.de", { address: NEUE_AULA, room: "Raum 301" }),
  adviser("7a", "Prof. Dr. Jörg Kinzig", "joerg.kinzig@uni-tuebingen.de"),
  adviser("7b", "Prof. Dr. Jörg Eisele", "eisele@jura.uni-tuebingen.de"),
]);

export function focusAdviser(area: string): Contact | null {
  return ADVISERS.get(area) ?? null;
}
