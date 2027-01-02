/**
 * Contacts, study links and the building of the Fachbereich Geowissenschaften at the Schnarrenbergstraße (Geowissenschaften,
 * Umweltnaturwissenschaften, Geoökologie, Applied & Environmental Geoscience); the Geographie's are with the other MathNat
 * departments. The Fachbereich has an adviser per subject, so most entries name their `programmes`.
 */
import type { Contact, Place, Portal } from "../types";
import { MAPS, MNF, ZPA_COUNTER_HOURS, deptLink, deptPlace, slots, tuebingen } from "./helpers";

const CHECKED = "2027-01-01";
const GEO = `${MNF}/geowissenschaften`;
const STUDIUM = `${GEO}/studium`;
const ORGANISATION = `${STUDIUM}/studienorganisation-organizing-your-studies`;
const ERASMUS = `${STUDIUM}/international-1/erasmus-geo-und-umweltnaturwissenschaften/`;
const GUZ = tuebingen("Schnarrenbergstraße 94–96", "72076");

const GEOWISSENSCHAFTEN = ["bsc-geowissenschaften", "msc-geowissenschaften"];
const GEOOEKOLOGIE = ["bsc-geooekologie", "msc-geooekologie"];
const UMWELTNATURWISSENSCHAFTEN = ["bsc-umweltnaturwissenschaften"];
const AEG = ["msc-applied-environmental-geoscience"];

interface Adviser {
  /** In the contacts' ids. */
  id: string;
  subject: string;
  /** The subject in the card's title, where its full name would break inside the word on a phone. */
  short?: string;
  /** The degrees, as the person's line says them. */
  role: string;
  programmes: readonly string[];
  name: string;
  email: string;
  phone: string;
  room: string;
  hours: Contact["hours"];
}

const BEER: Adviser = {
  id: "geooekologie",
  subject: "Geoökologie",
  role: "B.Sc. und M.Sc. Geoökologie, Telefon freitags",
  programmes: GEOOEKOLOGIE,
  name: "Dr. Alexander Beer",
  email: "studienberatung.gecko@ifg.uni-tuebingen.de",
  phone: "+49 7071 29-73126",
  room: "Raum 3R16",
  hours: [{ kind: "office", slots: slots([5], "09:30", "15:00"), room: "Raum 3R16" }],
};
const LEVEN: Adviser = {
  id: "umweltnaturwissenschaften",
  subject: "Umweltnaturwissenschaften",
  short: "UNW",
  role: "B.Sc. Umweltnaturwissenschaften",
  programmes: UMWELTNATURWISSENSCHAFTEN,
  name: "Dr. Carsten Leven",
  email: "umweltnaturwissenschaften@ifg.uni-tuebingen.de",
  phone: "+49 7071 29-73168",
  room: "Raum 4R35",
  hours: [
    { kind: "office", slots: slots([1], "14:00", "16:00"), room: "Raum 4R35, in der Vorlesungszeit" },
    { kind: "mail", slots: [] },
  ],
};
const MERKEL: Adviser = {
  id: "aeg",
  subject: "AEG",
  role: "M.Sc. Applied & Environmental Geoscience",
  programmes: AEG,
  name: "Dr. Peter Merkel",
  email: "peter.merkel@uni-tuebingen.de",
  phone: "+49 7071 29-78921",
  room: "Raum 3U16",
  hours: [{ kind: "appointment", slots: [], room: "Raum 3U16" }],
};
const MARKS: Adviser = {
  id: "geowissenschaften",
  subject: "Geowissenschaften",
  role: "B.Sc. und M.Sc. Geowissenschaften",
  programmes: GEOWISSENSCHAFTEN,
  name: "PD Dr. Michael Marks",
  email: "michael.marks@uni-tuebingen.de",
  phone: "+49 7071 29-73077",
  room: "Raum 5R33",
  hours: [{ kind: "appointment", slots: [], room: "Raum 5R33" }],
};

const person = ({ name, role, email, phone, room }: Adviser) => ({ name, role, email, phone, room });

const advice = (adviser: Adviser): Contact => ({
  id: `geowissenschaften-${adviser.id}-studienfachberatung`,
  department: "geowissenschaften",
  programmes: adviser.programmes,
  name: `Studienfachberatung ${adviser.short ?? adviser.subject}`,
  about: "Beratung zum Studiengang, zu Modulen und Anerkennung",
  address: GUZ,
  room: adviser.room,
  hours: adviser.hours,
  people: [person(adviser)],
  email: adviser.email,
  phone: adviser.phone,
  web: `${ORGANISATION}/studienberatung/`,
  source: { url: `${ORGANISATION}/studienberatung/`, checked: CHECKED },
});

/** The Erasmus places of one subject; `at`: where its coordinator sits. */
const erasmus = (
  { id, subject, programmes, name, email, phone }: Omit<Adviser, "role" | "room" | "hours">,
  at: Pick<Contact, "address" | "room">,
): Contact => ({
  id: `geowissenschaften-${id}-auslandsbuero`,
  department: "geowissenschaften",
  programmes,
  name: `Erasmus+ ${subject}`,
  about: "Austauschplätze und Bewerbung für Erasmus+ und CIVIS",
  ...at,
  hours: [],
  people: [{ name, role: "Erasmus-Koordination", email, phone }],
  email,
  phone,
  web: ERASMUS,
  source: { url: ERASMUS, checked: CHECKED },
});

export const GEOWISSENSCHAFTEN_CONTACTS: readonly Contact[] = [
  ...[MARKS, BEER, LEVEN, MERKEL].map(advice),
  {
    id: "geowissenschaften-pruefungsamt",
    department: "geowissenschaften",
    name: "Prüfungsamt (ZPA)",
    about: "Anträge, Anmeldung der Abschlussarbeit und Zeugnisse",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Elke Wenger",
        role: "Geo- und Umweltnaturwissenschaften, Geoökologie",
        email: "pruefungsamt.geowissenschaften@uni-tuebingen.de",
        phone: "+49 7071 29-76136",
      },
    ],
    email: "pruefungsamt.geowissenschaften@uni-tuebingen.de",
    phone: "+49 7071 29-76136",
    web: `${ORGANISATION}/pruefungsamt/`,
    source: { url: `${ORGANISATION}/pruefungsamt/`, checked: CHECKED },
  },
  {
    id: "geowissenschaften-fachschaft",
    department: "geowissenschaften",
    programmes: [...GEOWISSENSCHAFTEN, ...UMWELTNATURWISSENSCHAFTEN],
    name: "Fachschaft Geo-Umwi",
    about: "Studierendenvertretung der Geo- und Umweltnaturwissenschaften",
    address: GUZ,
    room: "Raum 3U12",
    hours: [{ kind: "meeting", slots: slots([4], "19:00"), room: "Raum 3U12" }],
    email: "fs.geo-umwi@ifg.uni-tuebingen.de",
    phone: "+49 7071 29-74798",
    web: `${STUDIUM}/fachschaften/`,
    source: { url: `${STUDIUM}/fachschaften/`, checked: CHECKED },
  },
  {
    // No meeting time: the Fachbereich's page and the council's own name different days.
    id: "geowissenschaften-gecko-fachschaft",
    department: "geowissenschaften",
    programmes: GEOOEKOLOGIE,
    name: "Fachschaft Geoökologie (GeckO)",
    about: "Studierendenvertretung, Laborkittel-Verleih und Veranstaltungen",
    address: GUZ,
    room: "Raum 3U12",
    hours: [],
    email: "fs-gecko@geowiss.uni-tuebingen.de",
    phone: "+49 7071 29-74798",
    web: "https://fsgecko-tuebingen.de/",
    source: { url: `${STUDIUM}/fachschaften/`, checked: CHECKED },
  },
  {
    id: "geowissenschaften-aeg-fachschaft",
    department: "geowissenschaften",
    programmes: AEG,
    name: "Fachschaft AEG",
    about: "Studierendenvertretung, trifft sich nach Bedarf",
    address: GUZ,
    room: "Raum 3U12",
    hours: [],
    email: "fs-aeg@ifg.uni-tuebingen.de",
    web: `${STUDIUM}/fachschaften/`,
    source: { url: `${STUDIUM}/fachschaften/`, checked: CHECKED },
  },
  ...[BEER, LEVEN, MERKEL].map((adviser) => erasmus(adviser, { address: GUZ, room: adviser.room })),
  // Prof. Nowak's group is in the Lothar-Meyer-Bau, not at the GUZ with the other coordinators.
  erasmus(
    {
      id: "geowissenschaften",
      subject: "Geowissenschaften",
      programmes: GEOWISSENSCHAFTEN,
      name: "Prof. Dr. Marcus Nowak",
      email: "marcus.nowak@uni-tuebingen.de",
      phone: "+49 7071 29-72648",
    },
    { address: tuebingen("Wilhelmstraße 56") },
  ),
];

const link = (suffix: string, name: string, about: string, url: string, programmes?: readonly string[]): Portal => ({
  ...deptLink("geowissenschaften", suffix, name, about, url),
  ...(programmes ? { programmes } : {}),
  source: { url, checked: CHECKED },
});

const PAGES = `${STUDIUM}/studiengaenge`;
const FORMS = "Modulhandbuch, Formulare, Infoliste und Fristen";

export const GEOWISSENSCHAFTEN_LINKS: readonly Portal[] = [
  link(
    "gecko-studienbeginn",
    "Start in die Geoökologie",
    "Infos für Erstsemester im Bachelor (Fachschaft)",
    "https://fsgecko-tuebingen.de/ersties/",
    ["bsc-geooekologie"],
  ),
  link(
    "gecko-master-studienbeginn",
    "Start in den Master Geoökologie",
    "Infos für Erstsemester im Master (Fachschaft)",
    "https://fsgecko-tuebingen.de/master/",
    ["msc-geooekologie"],
  ),
  link(
    "bsc-geowissenschaften-downloads",
    "Infos B.Sc. Geowissenschaften",
    FORMS,
    `${PAGES}/geowissenschaften/bsc-geowissenschaften/informationen-fuer-studierende/`,
    ["bsc-geowissenschaften"],
  ),
  link(
    "bsc-umweltnaturwissenschaften-downloads",
    "Infos B.Sc. Umweltnaturwissenschaften",
    FORMS,
    `${PAGES}/umweltnaturwissenschaften/informationen-fuer-studierende/`,
    UMWELTNATURWISSENSCHAFTEN,
  ),
  link(
    "bsc-geooekologie-downloads",
    "Infos B.Sc. Geoökologie",
    FORMS,
    `${PAGES}/geooekologie/bsc-geooekologie/informationen-fuer-studierende/`,
    ["bsc-geooekologie"],
  ),
  link(
    "msc-geowissenschaften-downloads",
    "Infos M.Sc. Geowissenschaften",
    "Modulhandbuch, Formulare und Infoliste (englisch)",
    `${PAGES}/geowissenschaften/msc-geowissenschaften-geosciences/information-for-students/`,
    ["msc-geowissenschaften"],
  ),
  link(
    "msc-aeg-downloads",
    "Infos M.Sc. AEG",
    "Modulhandbuch und Formulare (englisch)",
    `${PAGES}/applied-environmental-geoscience/information-for-students/`,
    AEG,
  ),
  link(
    "msc-geooekologie-downloads",
    "Infos M.Sc. Geoökologie",
    "Modulhandbuch, Formulare und Infoliste (englisch)",
    `${PAGES}/geooekologie/msc-geooekologie-geoecology/information-for-students/`,
    ["msc-geooekologie"],
  ),
  link(
    "exkursionen",
    "Exkursionen und Kartierkurse",
    "Termine, Anmeldung und Voraussetzungen",
    `${ORGANISATION}/excursions-and-mapping-courses/`,
  ),
  link(
    "praktika",
    "Praktika und Stellen",
    "Angebote des Fachbereichs und von Firmen",
    `${GEO}/fachbereich/aktuelles/jobs-und-praktika/`,
  ),
  link(
    "pruefungsausschuesse",
    "Prüfungsausschüsse",
    "Vorsitz je Studiengang und Anträge",
    `${ORGANISATION}/pruefungsausschuesse/`,
  ),
  link(
    "aktuelles",
    "Aktuelles rund ums Studium",
    "Hinweise des Fachbereichs, Pflichttermine vor Exkursionen",
    `${GEO}/fachbereich/aktuelles/aktuelles-rund-ums-studium/`,
  ),
];

export const GEOWISSENSCHAFTEN_PLACES: readonly Place[] = [
  deptPlace(
    "geowissenschaften",
    "guz",
    "Geo- und Umweltforschungszentrum (GUZ)",
    "Studienfachberatung, Fachschaften, Hörsaal und Labore",
    GUZ,
    `${MAPS}/karte-a-morgenstelle/schnarrenbergstrasse-94-96/`,
  ),
];
