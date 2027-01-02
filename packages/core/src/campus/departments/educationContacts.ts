/**
 * Contacts for the masters of the Institut für Erziehungswissenschaft, which each have an adviser of their own. Read on the
 * university's pages on 02.01.2027.
 */
import type { Contact } from "../types";
import { BILDUNG, ERWACHSENENBILDUNG, IFE, READ, SCHULFORSCHUNG, SOZIALPAEDAGOGIK } from "./educationPages";
import { slots, tuebingen } from "./helpers";

const IFE_ADVISERS = `${IFE}/studium/studienberatung-faq/ansprechpartnerinnen/`;
const MUENZGASSE_26 = tuebingen("Münzgasse 26", "72070");

export const EDUCATION_CONTACTS: readonly Contact[] = [
  {
    id: "erziehungswissenschaft-bildung-studienfachberatung",
    department: "erziehungswissenschaft",
    programmes: BILDUNG,
    name: "Studienfachberatung Bildung und Erziehung",
    about: "Studienorganisation, Anrechnung, Koordination des Studiengangs",
    address: MUENZGASSE_26,
    hours: [
      {
        kind: "appointment",
        slots: slots([3], "13:00", "14:00"),
        room: "Raum 203a",
        who: "Lukas Ahlhaus",
        online: true,
        email: "lukas-sean.ahlhaus@uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Lukas Ahlhaus, M.A.",
        role: "Studiengangskoordination",
        email: "lukas-sean.ahlhaus@uni-tuebingen.de",
        phone: "+49 7071 29-78375",
        room: "Raum 203a",
      },
      {
        name: "Dr. Laura Böckmann",
        role: "Anrechnung von Leistungen",
        email: "laura.boeckmann@uni-tuebingen.de",
        phone: "+49 7071 29-75289",
        room: "Raum 206a",
      },
      // The Institute's page names them without an address of their own.
      { name: "Flora Petrik", role: "Studienorganisation" },
    ],
    web: IFE_ADVISERS,
    source: { url: IFE_ADVISERS, checked: READ },
  },
  {
    id: "erziehungswissenschaft-erwachsenenbildung-studienfachberatung",
    department: "erziehungswissenschaft",
    programmes: ERWACHSENENBILDUNG,
    name: "Studienfachberatung Erwachsenenbildung",
    about: "Studienverlauf, Anrechnung und Fragen zum Studium",
    address: tuebingen("Münzgasse 11", "72070"),
    room: "2. OG, Raum 207",
    hours: [{ kind: "appointment", slots: [], who: "Dr. Sabine Digel", email: "sabine.digel@uni-tuebingen.de" }],
    people: [
      {
        name: "Dr. Sabine Digel",
        role: "Studienfachberatung",
        email: "sabine.digel@uni-tuebingen.de",
        phone: "+49 7071 29-72866",
        room: "Raum 207",
      },
    ],
    email: "sabine.digel@uni-tuebingen.de",
    phone: "+49 7071 29-72866",
    web: IFE_ADVISERS,
    source: { url: "https://uni-tuebingen.de/de/8479", checked: READ },
  },
  {
    // The Institute's adviser page names Petra Bauer, the programme's own page Barbara Stauber: both, each with their hours.
    id: "erziehungswissenschaft-sozialpaedagogik-studienfachberatung",
    department: "erziehungswissenschaft",
    programmes: SOZIALPAEDAGOGIK,
    name: "Studienfachberatung Sozialpädagogik (M.A.)",
    about: "Studienverlauf, Anrechnung, staatliche Anerkennung",
    address: tuebingen("Münzgasse 22-28", "72070"),
    hours: [
      {
        kind: "appointment",
        slots: slots([3], "12:15", "13:15"),
        room: "Raum 310",
        who: "Prof. Dr. Petra Bauer",
        online: true,
        booking: "https://nc.ife.uni-tuebingen.de/index.php/apps/calendar/appointment/NoRoHZECajKj",
      },
      {
        kind: "appointment",
        slots: slots([2], "16:00", "17:30"),
        room: "Raum 215",
        who: "Prof. Dr. Barbara Stauber",
        booking: "https://nc.ife.uni-tuebingen.de/index.php/apps/calendar/appointment/DLA2ykWkCwPa",
      },
    ],
    people: [
      {
        name: "Prof. Dr. Petra Bauer",
        role: "Studienfachberatung (laut Institut)",
        email: "petra.bauer@uni-tuebingen.de",
        phone: "+49 7071 29-76757",
        room: "Raum 310",
      },
      {
        name: "Prof. Dr. Barbara Stauber",
        role: "Studienfachberatung (laut Studiengangsseite)",
        email: "barbara.stauber@uni-tuebingen.de",
        phone: "+49 7071 29-78316",
        room: "Raum 215",
      },
    ],
    web: IFE_ADVISERS,
    source: { url: IFE_ADVISERS, checked: READ },
  },
  {
    id: "erziehungswissenschaft-schulforschung-studienfachberatung",
    department: "erziehungswissenschaft",
    programmes: SCHULFORSCHUNG,
    name: "Studienfachberatung Schulforschung",
    about: "Studienverlauf, Anrechnung und Fragen zum Studium",
    address: MUENZGASSE_26,
    room: "Raum 207a",
    hours: [
      {
        kind: "office",
        slots: slots([4], "16:00", "17:00"),
        room: "Raum 207a, Voranmeldung empfohlen",
        who: "Prof. Dr. Britta Kohler",
        email: "britta.kohler@uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Prof. Dr. Britta Kohler",
        role: "Studienfachberatung",
        email: "britta.kohler@uni-tuebingen.de",
        phone: "+49 7071 29-72407",
        room: "Raum 207a",
      },
    ],
    email: "britta.kohler@uni-tuebingen.de",
    phone: "+49 7071 29-72407",
    web: IFE_ADVISERS,
    source: { url: "https://uni-tuebingen.de/de/7820", checked: READ },
  },
];
