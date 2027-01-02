/**
 * Contacts for Fachbereich Neuphilologie (part 2): Anglistik, Sprachwissenschaft and Neuphilologie (M.A. Literatur- und Kulturtheorie).
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const ES = `${PHIL}/neuphilologie/englisches-seminar`;
const SFS = `${PHIL}/neuphilologie/seminar-fuer-sprachwissenschaft`;
const DS = `${PHIL}/neuphilologie/deutsches-seminar`;

const IAS = [
  "ba-interdisciplinary-american-studies",
  "ba-interdisciplinary-american-studies-with-integrated-year-abroad",
];

export const PHIL_SPRACH_NEUPHIL_CONTACTS: readonly Contact[] = [
  // ── Anglistik ──────────────────────────────────────────────────────────────
  {
    id: "anglistik-studienfachberatung",
    department: "anglistik",
    name: "English Department Helpdesk",
    about: "Erste Anlaufstelle für Stundenplan, Kurswahl, ALMA und Studium",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 555",
    hours: [
      {
        kind: "office",
        slots: [...slots([2], "12:00", "14:00"), ...slots([3], "10:30", "12:30"), ...slots([4], "11:00", "13:00")],
        room: "Raum 555",
      },
    ],
    email: "helpdesk@es.uni-tuebingen.de",
    phone: "+49 7071 29-74542",
    web: `${ES}/study/help-and-advice/helpdesk/`,
    source: { url: `${ES}/study/help-and-advice/helpdesk/`, checked: CHECKED },
  },
  {
    id: "anglistik-programmberatung",
    department: "anglistik",
    programmes: [...IAS, "ma-american-studies", "ma-english-linguistics"],
    name: "Studienfachberatung Englisches Seminar",
    about: "Studienfachberatung, Studiengangwechsel und Anerkennung",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      {
        kind: "appointment",
        programmes: ["ma-american-studies"],
        slots: slots([4], "16:00", "18:00"),
        room: "Raum 561",
        who: "Dr. Isabell Klaiber",
      },
      {
        kind: "office",
        programmes: IAS,
        slots: slots([2], "12:00", "13:30"),
        room: "Zoom",
        who: "PD Dr. Carsten Schinko",
      },
      {
        kind: "appointment",
        programmes: ["ma-english-linguistics"],
        slots: slots([4], "15:00", "16:00"),
        room: "Raum 407",
        who: "Dr. Paula Menéndez Benito",
        online: true,
      },
    ],
    people: [
      {
        name: "Dr. Thomas Gijswijt",
        role: "B.A. Interdisciplinary American Studies",
        email: "thomas.gijswijt@uni-tuebingen.de",
        phone: "+49 7071 29-72357",
        room: "Raum 560",
        programmes: IAS,
      },
      {
        name: "PD Dr. Carsten Schinko",
        role: "B.A. Interdisciplinary American Studies",
        email: "carsten.schinko@uni-tuebingen.de",
        phone: "+49 7071 29-72355",
        room: "Raum 559",
        programmes: IAS,
      },
      {
        name: "Dr. Isabell Klaiber",
        role: "M.A. American Studies",
        email: "isabell.klaiber@uni-tuebingen.de",
        phone: "+49 7071 29-75412",
        room: "Raum 561",
        programmes: ["ma-american-studies"],
      },
      {
        name: "Dr. Johanna Roering",
        role: "M.A. American Studies",
        email: "johanna.roering@uni-tuebingen.de",
        room: "Raum 507",
        programmes: ["ma-american-studies"],
      },
      {
        name: "Dr. Andreas Kehl",
        role: "M.A. English Linguistics",
        email: "andreas.kehl@uni-tuebingen.de",
        room: "Raum 469",
        programmes: ["ma-english-linguistics"],
      },
      {
        name: "Dr. Paula Menéndez Benito",
        role: "M.A. English Linguistics",
        email: "paula.menendez-benito@uni-tuebingen.de",
        room: "Raum 407",
        programmes: ["ma-english-linguistics"],
      },
    ],
    web: `${ES}/study/help-and-advice/`,
    source: { url: `${ES}/study/help-and-advice/`, checked: "2027-01-02" },
  },
  philPruefungsamt("anglistik", [
    { name: "Natalia Bezede", role: "Englisches Seminar", phone: "+49 7071 29-72568", room: "Raum 1.24" },
  ]),
  {
    id: "anglistik-fachschaft",
    department: "anglistik",
    name: "Fachschaft Anglistik/Amerikanistik",
    about: "Studentische Vertretung am Englischen Seminar",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 139",
    hours: [{ kind: "meeting", slots: slots([3], "18:15"), room: "Raum 139" }],
    email: "fachschaft.anglistik.tuebingen@gmail.com",
    web: `${ES}/study/fachschaft/`,
    source: { url: `${ES}/study/fachschaft/`, checked: CHECKED },
  },
  {
    id: "anglistik-auslandsbuero",
    department: "anglistik",
    name: "ERASMUS Office Englisches Seminar",
    about: "Erasmus+ und Auslandsstudium am Englischen Seminar",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 363",
    hours: [],
    email: "erasmus@es.uni-tuebingen.de",
    web: `${ES}/international/studying-abroad/`,
    source: { url: `${ES}/international/studying-abroad/`, checked: CHECKED },
  },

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
