/**
 * Contacts for Fachbereich Neuphilologie (part 2): Sprachwissenschaft and Neuphilologie (M.A. Literatur- und Kulturtheorie).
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
        programmes: ["hf-allgemeine-sprachwissenschaft", "nf-allgemeine-sprachwissenschaft"],
      },
      {
        name: "Jochen Saile",
        role: "B.A./NF Computerlinguistik (ISCL)",
        email: "iscl-ba-advisor@sfs.uni-tuebingen.de",
        phone: "+49 7071 29-78487",
        room: "Raum 154",
        programmes: ["ba-computerlinguistik", "nf-computerlinguistik"],
      },
      {
        name: "Todd Snider",
        role: "M.A. Allgemeine Sprachwissenschaft",
        email: "studienberatung-as-ma@sfs.uni-tuebingen.de",
        room: "Raum 166",
        programmes: ["ma-allgemeine-sprachwissenschaft"],
      },
      {
        name: "Çağrı Çöltekin",
        role: "M.A. Computerlinguistik (ISCL)",
        email: "iscl-ma-advisor@sfs.uni-tuebingen.de",
        programmes: ["ma-computerlinguistik"],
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
    about: "Beratung für M.A. Literatur- und Kulturtheorie (Theoriemaster)",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      {
        kind: "mail",
        for: ["master"],
        audience: "master",
        slots: [],
        email: "theoriemaster@nphil.uni-tuebingen.de",
      },
    ],
    people: [
      {
        name: "Prof. Dr. Evi Zemanek",
        role: "M.A. Literatur- und Kulturtheorie (Theoriemaster)",
        email: "theoriemaster@nphil.uni-tuebingen.de",
        for: ["master"],
      },
    ],
    email: "theoriemaster@nphil.uni-tuebingen.de",
    web: `${DS}/studiengaenge/ma-studiengaenge/ma-literatur-und-kulturtheorie-1/`,
    source: { url: `${DS}/studiengaenge/ma-studiengaenge/ma-literatur-und-kulturtheorie-1/`, checked: CHECKED },
  },
  philPruefungsamt("neuphilologie", [
    {
      name: "Dr. Eckhard Sauer",
      role: "M.A. Literatur- und Kulturtheorie",
      phone: "+49 7071 29-74343",
      room: "Raum 1.23",
    },
  ]),
];
