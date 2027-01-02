/** Contacts, pages and the building of the Pharmazeutisches Institut for the M.Sc. Pharmaceutical Sciences and Technologies. */
import type { Contact, Place, Portal } from "../types";
import { MAPS, MNF, morgenstelleLibPortals, tuebingen } from "./helpers";
import { READ, building, page } from "./medicalFaculty";

const INSTITUTE = `${MNF}/pharmaziebiochemie/teilbereich-pharmazie-pharmazeutisches-institut`;
const PST = `${INSTITUTE}/master-pharmaceutical-sciences-and-technologies`;
const LUKOWSKI = `${INSTITUTE}/pharmakologie-toxikologie-und-klinische-pharmazie/prof-dr-robert-lukowski/`;
const HOUSE = tuebingen("Auf der Morgenstelle 8", "72076");

export const PHARMAZIE_CONTACTS: readonly Contact[] = [
  {
    id: "pharmazie-studienfachberatung",
    department: "pharmazie",
    for: ["master"],
    name: "Studienfachberatung M.Sc. Pharmaceutical Sciences",
    about: "Studienverlauf, Vertiefungsmodule, Masterarbeit",
    address: HOUSE,
    room: "Büro 9A18",
    hours: [],
    people: [
      {
        name: "Prof. Dr. Robert Lukowski",
        role: "Studiengangskoordination",
        email: "robert.lukowski@uni-tuebingen.de",
        phone: "+49 7071 29-74550",
      },
    ],
    email: "robert.lukowski@uni-tuebingen.de",
    phone: "+49 7071 29-74550",
    web: `${PST}/`,
    source: { url: LUKOWSKI, checked: READ },
  },
  {
    // The page gives a mail address and no room; write from the university's address, with the Matrikelnummer.
    id: "pharmazie-pruefungsamt",
    department: "pharmazie",
    name: "Prüfungsamt Pharmazie",
    about: "Prüfungen, Atteste, Zulassung zur Masterarbeit. Von der Uni-Adresse schreiben, mit Matrikelnummer",
    hours: [{ kind: "appointment", slots: [] }],
    people: [{ name: "Dr. L. Matt" }],
    email: "pruefungsamt@pharm.uni-tuebingen.de",
    web: `${PST}/studienverlauf/`,
    source: { url: `${PST}/studienverlauf/`, checked: READ },
  },
];

export const PHARMAZIE_LINKS: readonly Portal[] = [
  page(
    "pharmazie",
    "master-aktuelles",
    "Aktuelles und Vertiefungsmodule",
    "Was dieses Semester angeboten wird, mit Anmeldeterminen",
    `${PST}/aktuelles/`,
    ["master"],
  ),
  page(
    "pharmazie",
    "master-downloads",
    "Studienverlauf und Masterarbeit",
    "Antrag auf Zulassung, Merkblatt, Titelblatt",
    `${PST}/studienverlauf/`,
    ["master"],
  ),
  page(
    "pharmazie",
    "master",
    "M.Sc. Pharmaceutical Sciences and Technologies",
    "Alle Module mit ihren Seiten",
    `${PST}/`,
    ["master"],
  ),
  page(
    "pharmazie",
    "pruefungsamt",
    "Krank bei einer Prüfung",
    "Formular und Fristen für das Attest, unter Aktuelles des Instituts",
    `${INSTITUTE}/aktuelles/`,
  ),
];

export const PHARMAZIE_PLACES: readonly Place[] = [
  building(
    "pharmazie",
    "morgenstelle-8",
    "Pharmazeutisches Institut",
    "Studienfachberatung, Büro 9A18",
    HOUSE,
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-8/`,
  ),
];

export const PHARMAZIE_PORTALS: readonly Portal[] = morgenstelleLibPortals("pharmazie");
