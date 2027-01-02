/**
 * Contacts for Fachbereich Neuphilologie (part 1): Germanistik, Anglistik, Romanistik.
 */
import type { Contact } from "../types";
import { CHECKED, PHIL, philPruefungsamt, slots, tuebingen } from "./helpers";

const DS = `${PHIL}/neuphilologie/deutsches-seminar`;
const ES = `${PHIL}/neuphilologie/englisches-seminar`;
const ROM = `${PHIL}/neuphilologie/romanisches-seminar`;

export const PHIL_NEUPHIL_CONTACTS: readonly Contact[] = [
  // ── Germanistik ────────────────────────────────────────────────────────────
  {
    id: "germanistik-studienfachberatung",
    department: "germanistik",
    name: "Studienfachberatung Deutsches Seminar",
    about: "Beratung für B.A. Germanistik, Internationale Literaturen, Lehramt Deutsch und M.A.",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    people: [
      {
        name: "PD Dr. Ulrich Barton",
        role: "B.A. Germanistik",
        email: "ba-beratung@ds.uni-tuebingen.de",
        for: ["bachelor", "minor"],
        programmes: ["hf-germanistik", "nf-germanistik"],
      },
      {
        name: "Dr. Max Roehl",
        role: "B.A. Internationale Literaturen",
        email: "max.roehl@uni-tuebingen.de",
        phone: "+49 7071 29-78427",
        room: "Raum 318",
        for: ["bachelor", "minor"],
        programmes: ["hf-internationale-literaturen", "nf-internationale-literaturen"],
      },
      { name: "Prof. Dr. Irene Rapp", role: "B.Ed. Deutsch", for: ["teaching"] },
      { name: "Dr. Stefan Knödler", role: "M.Ed. Deutsch", for: ["teaching"] },
      {
        name: "Prof. Dr. Sandra Linden & Cornelius Mülke",
        role: "M.A. Deutsche Literatur",
        email: "literaturmaster@ds.uni-tuebingen.de",
        programmes: ["ma-deutsche-literatur"],
      },
    ],
    web: `${DS}/studiengaenge/studienberatung/`,
    source: { url: `${DS}/studiengaenge/studienberatung/`, checked: CHECKED },
  },
  philPruefungsamt("germanistik", [
    {
      name: "Dr. Eckhard Sauer",
      role: "B.A. & M.A. am Deutschen Seminar",
      phone: "+49 7071 29-74343",
      room: "Raum 1.23",
      for: ["bachelor", "minor", "master"],
    },
    { name: "Höbel", role: "Lehramt Deutsch", phone: "+49 7071 29-72911", room: "Raum 1.19", for: ["teaching"] },
  ]),
  {
    id: "germanistik-fachschaft",
    department: "germanistik",
    name: "Fachschaft Germanistik",
    about: "Studentische Vertretung für Germanistik und Lehramt Deutsch",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [{ kind: "meeting", slots: slots([3], "20:15"), room: "Fachschaftsräume hinter der Liegewiese" }],
    email: "fachschaft.germanistik@ds.uni-tuebingen.de",
    web: "https://fachschaftgermanistiktue.wordpress.com/",
    source: { url: `${DS}/studiengaenge/fachschaft-germanistik/`, checked: CHECKED },
  },
  {
    id: "germanistik-auslandsbuero",
    department: "germanistik",
    name: "Erasmus-Koordination Deutsches Seminar",
    about: "Fragen zum Erasmus-Austausch am Deutschen Seminar",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 515",
    hours: [],
    people: [
      {
        name: "PD Dr. Christoph Kleinschmidt",
        role: "Erasmus-Koordination",
        email: "christoph.kleinschmidt@uni-tuebingen.de",
        phone: "+49 7071 29-74331",
        room: "Raum 515",
      },
    ],
    email: "christoph.kleinschmidt@uni-tuebingen.de",
    phone: "+49 7071 29-74331",
    web: `${DS}/international/erasmus/`,
    source: { url: `${DS}/international/erasmus/`, checked: CHECKED },
  },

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
  philPruefungsamt("anglistik", [
    { name: "Natalia Bezede", role: "Englisches Seminar", phone: "+49 7071 29-72568", room: "Raum 1.24" },
    {
      name: "Gramm",
      role: "Skandinavistik",
      phone: "+49 7071 29-75278",
      room: "Raum 1.25",
      programmes: ["nf-skandinavistik-mediaevistik"],
    },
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

  // ── Romanistik ─────────────────────────────────────────────────────────────
  {
    id: "romanistik-studienfachberatung",
    department: "romanistik",
    for: ["teaching"],
    name: "Studienfachberatung Romanistik",
    about: "Studienberatung und Anerkennungen (B.Ed./M.Ed.)",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [
      { kind: "office", slots: slots([4], "15:00", "16:00"), room: "Raum 328", who: "Dr. Susanne Gramatzki (M.Ed.)" },
    ],
    people: [
      {
        name: "Apl. Prof. Dr. Rembert Eufe",
        role: "B.Ed. Romanistik",
        email: "rembert.eufe@uni-tuebingen.de",
        phone: "+49 7071 29-78480",
        room: "Raum 434",
      },
      {
        name: "Dr. Susanne Gramatzki",
        role: "M.Ed. Romanistik",
        email: "susanne.gramatzki@uni-tuebingen.de",
        phone: "+49 7071 29-75754",
        room: "Raum 328",
      },
    ],
    web: `${ROM}/studium/studienberatung/`,
    source: { url: `${ROM}/studium/studienberatung/`, checked: CHECKED },
  },
  philPruefungsamt("romanistik", [
    {
      name: "Nguyen",
      role: "Französisch, Italienisch, Spanisch, M.A. Romanische Sprachwissenschaft",
      phone: "+49 7071 29-77085",
      room: "Raum 1.31",
      programmes: [
        ...["franzoesisch", "italienisch", "spanisch"].flatMap((l) => [`hf-${l}`, `nf-${l}`, `bed-${l}`, `med-${l}`]),
        "ma-romanische-sprachwissenschaft",
      ],
    },
    {
      name: "Höbel",
      role: "Lateinamerikastudien, Cultures of the Global South",
      phone: "+49 7071 29-72911",
      room: "Raum 1.19",
      programmes: ["ba-lateinamerikastudien", "ma-cultures-of-the-global-south"],
    },
  ]),
  {
    id: "romanistik-fachschaft",
    department: "romanistik",
    name: "Fachschaft Romanistik",
    about: "Studentische Vertretung am Romanischen Seminar",
    address: tuebingen("Wilhelmstraße 50"),
    room: "Raum 139",
    hours: [{ kind: "meeting", slots: slots([2], "10:30"), room: "Raum 139" }],
    email: "fachschaft@romanistik.uni-tuebingen.de",
    web: `${ROM}/studium/fachschaft/`,
    source: { url: `${ROM}/studium/fachschaft/`, checked: CHECKED },
  },
  {
    id: "romanistik-auslandsbuero",
    department: "romanistik",
    name: "Auslandsstudium & Erasmus Romanistik",
    about: "Erasmus+ nach Sprachen: Französisch und Spanisch über ILIAS, Italienisch bis 20. Januar per E-Mail",
    address: tuebingen("Wilhelmstraße 50"),
    hours: [],
    people: [
      {
        name: "Nicolas Heslault",
        role: "Erasmus Frankreich, Belgien, Schweiz",
        email: "nicolas.heslault@uni-tuebingen.de",
        phone: "+49 7071 29-78474",
        room: "Raum 233",
      },
      { name: "Vittorio Prada", role: "Erasmus Italien", email: "vittorio.prada@uni-tuebingen.de" },
      {
        name: "Daniele Stramigioli",
        role: "Erasmus Italien",
        email: "daniele.stramigioli@romanistik.uni-tuebingen.de",
      },
      {
        name: "Carla Miotto",
        role: "Erasmus Spanien",
        email: "carla.miotto@uni-tuebingen.de",
        phone: "+49 7071 29-74308",
        room: "Raum 437",
      },
      { name: "Bello Rivas", role: "Erasmus Spanien", email: "bellorivas@uni-tuebingen.de", room: "Raum 435" },
      {
        name: "Suzana Vasconcelos de Melo",
        role: "Erasmus Portugal",
        email: "suzana.vasconcelos-de-melo@uni-tuebingen.de",
        phone: "+49 7071 29-78478",
        room: "Raum 234",
      },
    ],
    email: "romanistik@uni-tuebingen.de",
    web: `${ROM}/studium/studium-im-ausland/`,
    source: { url: `${ROM}/studium/studium-im-ausland/`, checked: "2027-01-01" },
  },
];
