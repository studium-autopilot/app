/**
 * Contacts for Fachbereich Neuphilologie (part 2): Sprachwissenschaft and Neuphilologie (Theoriemaster / Int. Literaturen).
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const SFS = `${PHIL}/neuphilologie/seminar-fuer-sprachwissenschaft`;
const DS = `${PHIL}/neuphilologie/deutsches-seminar`;

export const PHIL_SPRACH_NEUPHIL_CONTACTS: readonly Contact[] = [
  // ── Sprachwissenschaft ─────────────────────────────────────────────────────
  {
    id: "sprachwissenschaft-studienfachberatung",
    department: "sprachwissenschaft",
    name: "Studienfachberatung Sprachwissenschaft",
    about: "Beratung für Allgemeine Sprachwissenschaft und Computerlinguistik (ISCL)",
    address: tuebingen("Keplerstraße 2"),
    hours: [{ kind: "mail", slots: [] }],
    people: [
      {
        name: "Jekaterina Mažara",
        role: "B.A. Allgemeine Sprachwissenschaft",
        email: "studienberatung-asw-ba@semsprach.uni-tuebingen.de",
        room: "Raum 168",
        for: ["bachelor", "minor"],
      },
      {
        name: "Jochen Saile",
        role: "B.A./NF Computerlinguistik (ISCL)",
        email: "iscl-ba-advisor@sfs.uni-tuebingen.de",
        for: ["bachelor", "minor"],
      },
      {
        name: "Todd Snider",
        role: "M.A. Allgemeine Sprachwissenschaft",
        email: "studienberatung-as-ma@sfs.uni-tuebingen.de",
        for: ["master"],
      },
      {
        name: "Çağrı Çöltekin",
        role: "M.A. Computerlinguistik (ISCL)",
        email: "iscl-ma-advisor@sfs.uni-tuebingen.de",
        for: ["master"],
      },
    ],
    web: `${SFS}/studium-lehre/studiengaenge/allgemeine-sprachwissenschaft/`,
    source: { url: `${SFS}/studium-lehre/studiengaenge/allgemeine-sprachwissenschaft/`, checked: CHECKED },
  },
  philPruefungsamt("sprachwissenschaft", [
    {
      name: "Dr. Eckhard Sauer",
      role: "Allgemeine Sprachwissenschaft & Computerlinguistik",
      phone: "+49 7071 29-74343",
      room: "Raum 1.23",
    },
  ]),
  {
    id: "sprachwissenschaft-fachschaft",
    department: "sprachwissenschaft",
    name: "Fachschaft Sprachwissenschaft",
    about: "Vertretung für Allgemeine Sprachwissenschaft und Computerlinguistik",
    address: tuebingen("Keplerstraße 2"),
    room: "Raum 291",
    hours: [{ kind: "meeting", slots: slots([3], "18:30"), room: "Brechtbau, Raum 035" }],
    email: "fachschaft@semsprach.uni-tuebingen.de",
    web: "https://fs-linguistics.github.io/",
    source: { url: "https://fs-linguistics.github.io/contact/", checked: CHECKED },
  },
  {
    id: "sprachwissenschaft-auslandsbuero",
    department: "sprachwissenschaft",
    name: "Erasmus-Beratung Sprachwissenschaft",
    about: "Erasmus+-Austausch am Seminar für Sprachwissenschaft",
    address: tuebingen("Keplerstraße 2"),
    hours: [],
    people: [{ name: "Johannes Dellert", role: "Erasmus-Beratung", email: "erasmus@sfs.uni-tuebingen.de" }],
    email: "erasmus@sfs.uni-tuebingen.de",
    web: `${SFS}/studium-lehre/erasmus/`,
    source: { url: `${SFS}/studium-lehre/erasmus/`, checked: CHECKED },
  },

  // ── Neuphilologie ──────────────────────────────────────────────────────────
  {
    id: "neuphilologie-studienfachberatung",
    department: "neuphilologie",
    name: "Studienfachberatung Neuphilologie",
    about: "Beratung für M.A. Literatur- und Kulturtheorie & Internationale Literaturen",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      {
        kind: "mail",
        for: ["master"],
        audience: "master",
        slots: [],
        email: "theoriemaster@nphil.uni-tuebingen.de",
      },
      {
        kind: "office",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: slots([4], "11:00", "12:00"),
        room: "Raum 318",
        who: "Dr. Max Roehl",
        email: "max.roehl@uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Prof. Dr. Evi Zemanek",
        role: "M.A. Literatur- und Kulturtheorie (Theoriemaster)",
        email: "theoriemaster@nphil.uni-tuebingen.de",
        for: ["master"],
      },
      {
        name: "Dr. Max Roehl",
        role: "Internationale Literaturen",
        email: "max.roehl@uni-tuebingen.de",
        phone: "+49 7071 29-78427",
        room: "Raum 318",
        for: ["bachelor", "minor"],
      },
    ],
    email: "theoriemaster@nphil.uni-tuebingen.de",
    web: `${DS}/studiengaenge/ma-studiengaenge/ma-literatur-und-kulturtheorie-1/`,
    source: { url: `${DS}/studiengaenge/ma-studiengaenge/ma-literatur-und-kulturtheorie-1/`, checked: CHECKED },
  },
  philPruefungsamt("neuphilologie", [
    {
      name: "Dr. Eckhard Sauer",
      role: "Internationale Literaturen & Literatur- und Kulturtheorie",
      phone: "+49 7071 29-74343",
      room: "Raum 1.23",
    },
  ]),
  {
    id: "neuphilologie-fachschaft",
    department: "neuphilologie",
    name: "Fachschaft Internationale Literaturen",
    about: "Studentische Vertretung im Brechtbau Raum 141",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 141",
    hours: [],
    email: "fs-il.tuebingen@web.de",
    web: `${DS}/abteilungen/internationale-literaturen/il-fachschaft/`,
    source: { url: `${DS}/abteilungen/internationale-literaturen/il-fachschaft/`, checked: CHECKED },
  },
  {
    id: "neuphilologie-auslandsbuero",
    department: "neuphilologie",
    name: "Erasmus-Koordination Int. Literaturen",
    about: "Erasmus+-Austausch der Abteilung Internationale Literaturen",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    people: [
      {
        name: "Julian Sieler, M.A.",
        role: "Erasmus-Koordination",
        email: "erasmus.internationale-literaturen@ds.uni-tuebingen.de",
      },
    ],
    email: "erasmus.internationale-literaturen@ds.uni-tuebingen.de",
    web: `${DS}/abteilungen/internationale-literaturen/erasmus/`,
    source: { url: `${DS}/abteilungen/internationale-literaturen/erasmus/`, checked: CHECKED },
  },
];
