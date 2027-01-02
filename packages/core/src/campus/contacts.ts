/**
 * The offices of `Kontakte & Orte`, as their pages said on the day in `source.checked`. Only what the page itself states is
 * here: an office whose page names no hours has none (the Fachbereich's exchange office), and a room the page doesn't give is
 * left out. Hours that differ by degree carry `for`.
 */
import { DEPARTMENT_CONTACTS } from "./departments";
import type { Address, Contact, WeeklySlot } from "./types";

const CHECKED = "2026-11-11";
/** Read again for round O1, with the people Obsidian named. */
const RECHECKED = "2026-11-12";

const WIWI =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft";
const SFB_PAGE = `${WIWI}/studium/service-beratung/studienfachberatung/ansprechpartner/`;
const OUTGOING_PAGE = `${WIWI}/international/outgoing-students/studying-in-europe-erasmus/`;

const tuebingen = (street: string, postcode = "72074"): Address => ({ street, postcode, city: "Tübingen" });

/** "10:00" → minutes after midnight. */
function minute(clock: string): number {
  const [h = "0", m = "0"] = clock.split(":");
  return Number(h) * 60 + Number(m);
}

/** One slot on each of `weekdays` (1 = Monday). */
function slots(weekdays: readonly number[], start: string, end?: string): WeeklySlot[] {
  return weekdays.map((weekday) =>
    end === undefined ? { weekday, start: minute(start) } : { weekday, start: minute(start), end: minute(end) },
  );
}

export const CONTACTS: readonly Contact[] = [
  {
    id: "studienfachberatung",
    department: "wiwi",
    name: "Studienfachberatung",
    about: "Studienplan und Fragen zum Studium",
    address: tuebingen("Nauklerstraße 47"),
    hours: [
      {
        kind: "appointment",
        for: ["bachelor", "minor"],
        audience: "bachelor",
        slots: [...slots([2, 3], "10:00", "12:00"), ...slots([4], "8:40", "11:20")],
        room: "Raum 027, donnerstags 026",
        who: "Di Hann, Mi Stoppel, Do Goletz",
        booking: "https://www.supersaas.de/schedule/StudienfachberatungWiwi/Terminevergabe_Beratung_Wiwi",
      },
      {
        kind: "appointment",
        for: ["master"],
        audience: "master",
        slots: slots([4], "13:20", "15:20"),
        room: "Raum 307",
        online: true,
        booking: "https://www.etermin.net/master",
      },
      { kind: "mail", for: ["teaching"], audience: "teaching", slots: [], email: "widi@wiwi.uni-tuebingen.de" },
    ],
    email: "studienfachberatung@wiwi.uni-tuebingen.de",
    phone: "+49 7071 29-76415",
    web: SFB_PAGE,
    source: { url: SFB_PAGE, checked: RECHECKED },
  },
  {
    id: "pruefungsamt",
    department: "wiwi",
    name: "Prüfungsamt",
    about: "Prüfungsanmeldung, Verbuchung, Zeugnis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: [
      { kind: "counter", slots: slots([1, 2, 3, 4], "10:00", "12:00"), room: "Raum 0.01" },
      { kind: "mail", slots: [] },
    ],
    people: [
      {
        name: "Rainer Bauer",
        role: "Leitung",
        email: "rainer.bauer@uni-tuebingen.de",
        phone: "+49 7071 29-72569",
        room: "Raum 1.11",
        for: ["bachelor", "master", "minor"],
      },
      {
        name: "Ann-Kathrin Münsinger",
        email: "ann-kathrin.muensinger@uni-tuebingen.de",
        phone: "+49 7071 29-78211",
        room: "Raum 1.01a",
        for: ["bachelor", "master", "minor"],
      },
      {
        name: "Daniela Junk",
        role: "Stellvertretende Leitung",
        email: "daniela.junk@uni-tuebingen.de",
        phone: "+49 7071 29-76746",
        for: ["bachelor", "master", "minor"],
      },
    ],
    // The Fachbereich's own page: its exam dates, deadlines and forms; the contact page is a tap from there.
    web: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/",
    source: {
      url: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/zustaendigkeiten-und-sprechzeiten/",
      checked: RECHECKED,
    },
  },
  {
    id: "fachschaft",
    department: "wiwi",
    name: "Fachschaft WiWi (FFW)",
    about: "Ersti-Wochen, Infocafés, Vertretung in den Gremien",
    address: tuebingen("Nauklerstraße 47"),
    hours: [{ kind: "meeting", slots: slots([1], "20:15"), room: "Mohlstraße 36, Raum E02" }],
    email: "ffw.tuebingen@gmail.com",
    web: "https://www.ffwtuebingen.de/",
    source: { url: "https://www.ffwtuebingen.de/", checked: CHECKED },
  },
  {
    id: "auslandsbuero",
    department: "wiwi",
    name: "Auslandsstudium am Fachbereich",
    about: "Erasmus-Bewerbung, Partnerhochschulen",
    address: tuebingen("Nauklerstraße 47"),
    room: "Büro 113",
    hours: [],
    // Both are reached through the mailbox below; the page asks not to write to personal addresses.
    people: [
      { name: "Sarah Düring", role: "Studierendenmobilität" },
      { name: "Prof. Dr. Frank Stähler", role: "Erasmus-Fachkoordinator" },
    ],
    email: "exchange@wiwi.uni-tuebingen.de",
    phone: "+49 7071 29-78185",
    web: OUTGOING_PAGE,
    source: { url: OUTGOING_PAGE, checked: RECHECKED },
  },
  ...DEPARTMENT_CONTACTS,
  {
    id: "international-office",
    name: "International Office, Erasmus-Büro",
    about: "Erasmus-Stipendium, Aufenthalt im Ausland",
    address: tuebingen("Wilhelmstraße 9"),
    room: "Zimmer 12",
    hours: [{ kind: "office", slots: slots([2, 4], "9:00", "12:00") }],
    email: "outgoing@erasmus.uni-tuebingen.de",
    phone: "+49 7071 29-77496",
    web: "https://uni-tuebingen.de/einrichtungen/verwaltung/v-international-office/",
    source: { url: OUTGOING_PAGE, checked: CHECKED },
  },
  {
    id: "zentrale-studienberatung",
    name: "Zentrale Studienberatung",
    about: "Studienwahl, Fachwechsel, Schwierigkeiten im Studium",
    address: tuebingen("Wilhelmstraße 19"),
    room: "3. OG",
    hours: [
      { kind: "walkIn", slots: [...slots([2, 5], "10:30", "12:00"), ...slots([1, 4], "14:30", "16:00")] },
      {
        kind: "phone",
        slots: [...slots([2, 5], "9:00", "10:30"), ...slots([1, 4], "13:00", "14:30")],
        phone: "+49 7071 29-72555",
      },
    ],
    email: "zsb@uni-tuebingen.de",
    web: "https://uni-tuebingen.de/studium/beratung-und-info/zentrale-studienberatung/",
    source: { url: "https://uni-tuebingen.de/studium/beratung-und-info/zentrale-studienberatung/", checked: CHECKED },
  },
  {
    id: "studierendensekretariat",
    name: "Studierendensekretariat",
    about: "Einschreibung, Rückmeldung, Studierendenausweis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: [
      {
        kind: "office",
        for: ["bachelor", "minor", "teaching", "stateExam", "theology"],
        audience: "bachelor",
        slots: [...slots([2, 5], "10:00", "12:00"), ...slots([3], "10:00", "14:00")],
        room: "Service Point, Raum 0.01",
      },
      {
        kind: "office",
        for: ["master", "teaching"],
        audience: "master",
        slots: [...slots([1], "12:00", "14:00"), ...slots([4], "10:00", "12:00")],
        room: "Service Point, Raum 0.01",
      },
      {
        kind: "phone",
        slots: [...slots([1, 2, 3, 4, 5], "8:30", "11:30"), ...slots([1, 2, 3, 4], "13:00", "15:00")],
        phone: "+49 7071 29-74444",
      },
    ],
    email: "studierendensekretariat@zv.uni-tuebingen.de",
    web: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/studierendenabteilung/studierendensekretariat/",
    source: {
      url: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/studierenden-service-point-ssp/",
      checked: CHECKED,
    },
  },
];
