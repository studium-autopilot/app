/**
 * Contacts for Sportwissenschaft (B.Sc. with its four Profile, the two M.Sc. and Lehramt Sport). The advisers' rooms and hours are those of the
 * institute's list for WS 2026/27 (12.10.2026 to 06.02.2027), linked as "Sprechzeiten (PDF)" from each adviser's page.
 */
import type { Contact, OfficeHours, Person } from "../types";
import { WISO_SOZ, ZPA_COUNTER_HOURS, ZPA_WISO, slots, tuebingen } from "./helpers";

const SPORT = `${WISO_SOZ}/sportwissenschaft`;
const CHECKED = "2026-12-29";

/** One entry per adviser: they sit in three buildings, and the card opens the map with its entry's address. */
const adviser = (
  key: string,
  scope: Pick<Contact, "for" | "programmes">,
  entry: Pick<Contact, "address" | "room"> & { hours: OfficeHours; person: Person & { email: string; phone: string } },
): Contact => ({
  id: `sportwissenschaft-${key}-studienfachberatung`,
  department: "sportwissenschaft",
  ...scope,
  name: "Studienfachberatung Sport",
  about: "Studienplanung, Anrechnung und Anerkennung; Sprechzeiten im WS 2026/27",
  address: entry.address,
  ...(entry.room ? { room: entry.room } : {}),
  hours: [entry.hours],
  people: [entry.person],
  email: entry.person.email,
  phone: entry.person.phone,
  web: `${SPORT}/kontakt/`,
  source: { url: `${SPORT}/kontakt/`, checked: CHECKED },
});

const WAECHTERSTRASSE = tuebingen("Wächterstraße 67");

const ADVISERS: readonly Contact[] = [
  adviser(
    "gesundheitsfoerderung",
    { programmes: ["bsc-sportwissenschaft-gesundheitsfoerderung"] },
    {
      address: tuebingen("Wilhelmstraße 124"),
      room: "Raum 24",
      hours: { kind: "appointment", slots: slots([3], "10:30", "12:00"), online: true },
      person: {
        name: "Sven Lange",
        role: "Profil Gesundheitsförderung",
        email: "studienberatung.gesundheitsfoerderung@ifs.uni-tuebingen.de",
        phone: "+49 7071 29-76494",
      },
    },
  ),
  adviser(
    "sportmanagement",
    { programmes: ["bsc-sportwissenschaft-sportmanagement"] },
    {
      address: WAECHTERSTRASSE,
      room: "Raum 301",
      hours: { kind: "appointment", slots: slots([1, 3], "11:00", "12:00"), online: true },
      person: {
        name: "PD Dr. Marcel Fahrner",
        role: "Profil Sportmanagement",
        email: "marcel.fahrner@uni-tuebingen.de",
        phone: "+49 7071 29-72632",
      },
    },
  ),
  adviser(
    "medien-und-kommunikation",
    { programmes: ["bsc-sportwissenschaft-medien-und-kommunikation"] },
    {
      address: WAECHTERSTRASSE,
      room: "Raum 103",
      hours: {
        kind: "appointment",
        slots: [...slots([3], "09:00", "10:00"), ...slots([3], "17:00", "18:00")],
      },
      person: {
        name: "Dr. Verena Burk",
        role: "Profil Medien und Kommunikation",
        email: "verena.burk@uni-tuebingen.de",
        phone: "+49 7071 29-78425",
      },
    },
  ),
  adviser(
    "coaching-im-sport",
    { programmes: ["bsc-sportwissenschaft-coaching-im-sport"] },
    {
      address: tuebingen("Sand 14", "72076"),
      room: "EG, Raum C108",
      hours: { kind: "appointment", slots: slots([2], "14:30", "15:30") },
      person: {
        name: "Dr. Jannika John",
        role: "Profil Coaching im Sport",
        email: "jannika.john@uni-tuebingen.de",
        phone: "+49 7071 29-72654",
      },
    },
  ),
  adviser(
    "msc-sportmanagement",
    { programmes: ["msc-sportmanagement"] },
    {
      address: WAECHTERSTRASSE,
      room: "Raum 301",
      hours: { kind: "appointment", slots: slots([1, 3], "11:00", "12:00"), online: true },
      person: {
        name: "PD Dr. Marcel Fahrner",
        role: "M.Sc. Sportmanagement",
        email: "marcel.fahrner@uni-tuebingen.de",
        phone: "+49 7071 29-72632",
      },
    },
  ),
  adviser(
    "msc-sportwissenschaft",
    { programmes: ["msc-sportwissenschaft"] },
    {
      address: tuebingen("Sand 14", "72076"),
      room: "2. Stock, Raum C320",
      hours: { kind: "walkIn", slots: slots([2], "13:30", "14:30") },
      person: {
        name: "Dr. Alexander Schurr",
        role: "M.Sc. Sportwissenschaft",
        email: "alexander.schurr@uni-tuebingen.de",
        phone: "+49 7071 29-72680",
      },
    },
  ),
  adviser(
    "lehramt",
    { for: ["teaching"] },
    {
      address: WAECHTERSTRASSE,
      room: "Raum 204",
      hours: {
        kind: "appointment",
        slots: [...slots([2], "13:00", "14:00"), ...slots([3], "09:00", "10:00")],
      },
      person: {
        name: "PD Dr. Andreas Hoffmann",
        role: "Studienberatung Lehramt Sport (B.Ed./M.Ed.)",
        email: "andreas.hoffmann@uni-tuebingen.de",
        phone: "+49 7071 29-72077",
      },
    },
  ),
];

export const WISO_SPORT_CONTACTS: readonly Contact[] = [
  ...ADVISERS,
  {
    id: "sportwissenschaft-pruefungsamt",
    department: "sportwissenschaft",
    name: "Prüfungsamt Sportwissenschaft (ZPA)",
    about: "Prüfungsanmeldung, Verbuchung, Zeugnis",
    address: tuebingen("Wilhelmstraße 19"),
    hours: ZPA_COUNTER_HOURS,
    people: [
      {
        name: "Sabine Paetz",
        role: "Bachelor- und Masterstudiengänge der Sportwissenschaft",
        email: "pa-sport@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-72629",
        room: "Raum 1.26",
        for: ["bachelor", "master"],
      },
      {
        name: "Bianca Idler",
        role: "Sportwissenschaft (B.Ed., M.Ed.)",
        email: "pa-sport@wiso.uni-tuebingen.de",
        phone: "+49 7071 29-76815",
        for: ["teaching"],
      },
    ],
    email: "pa-sport@wiso.uni-tuebingen.de",
    web: `${ZPA_WISO}/fachbereich-sozialwissenschaften/sportwissenschaft/`,
    source: { url: `${ZPA_WISO}/zustaendigkeiten-und-sprechzeiten/`, checked: CHECKED },
  },
  {
    id: "sportwissenschaft-praktikumsbuero",
    department: "sportwissenschaft",
    for: ["bachelor"],
    name: "Praktikumsbüro (IfS)",
    about: "Berufsfeldpraktikum (B.Sc.): Antrag vor Antritt, Praktikumstag",
    address: tuebingen("Sand 14", "72076"),
    room: "2. Stock, Raum C313",
    hours: [
      {
        kind: "appointment",
        slots: slots([1], "10:00", "11:00"),
        who: "Dr. Florian Schultz",
        online: true,
        email: "florian.schultz@uni-tuebingen.de",
      },
    ],
    email: "florian.schultz@uni-tuebingen.de",
    phone: "+49 7071 29-72653",
    web: `${SPORT}/studium/praktikumsbuero/`,
    source: { url: `${SPORT}/studium/praktikumsbuero/`, checked: CHECKED },
  },
  {
    id: "sportwissenschaft-fachschaft",
    department: "sportwissenschaft",
    name: "Fachschaft Sport",
    about: "Vertretung der Sportstudierenden, Events, Gremien",
    address: tuebingen("Wilhelmstraße 124"),
    hours: [],
    email: "fs-sport@uni-tuebingen.de",
    web: "https://www.fachschaft-sport-tuebingen.com/",
    source: { url: "https://www.fachschaft-sport-tuebingen.com/", checked: CHECKED },
  },
  {
    id: "sportwissenschaft-auslandsbuero",
    department: "sportwissenschaft",
    name: "Auslandsstudium am IfS (Erasmus+)",
    about: "Erasmus+ (Bewerbung ab dem 2. Fachsemester) und internationale Kooperationen",
    address: tuebingen("Wächterstraße 67"),
    room: "1. Stock, Raum 103",
    hours: [],
    people: [
      {
        name: "Dr. Verena Burk",
        role: "Erasmus / Austausch-Kooperationen",
        email: "verena.burk@uni-tuebingen.de",
        phone: "+49 7071 29-78425",
        room: "1. Stock, Raum 103",
      },
    ],
    email: "verena.burk@uni-tuebingen.de",
    phone: "+49 7071 29-78425",
    web: `${SPORT}/studium/auslandsstudium/`,
    source: { url: `${SPORT}/studium/auslandsstudium/`, checked: CHECKED },
  },
];
