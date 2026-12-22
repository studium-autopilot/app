/**
 * Buildings and portals for all 13 Philosophische Fakultät departments.
 */
import type { Place, Portal } from "../types";
import { MAPS, PHIL, brechtbauPlace, brechtbauPortal, deptPlace, deptPortal, slots, tuebingen } from "./helpers";

const PHILO = `${PHIL}/philosophie-rhetorik-medien/philosophisches-seminar`;
const HIST = `${PHIL}/geschichtswissenschaft`;
const ETHNO = `${PHIL}/asien-orient-wissenschaften/ethnologie`;
const KOR = `${PHIL}/asien-orient-wissenschaften/koreanistik`;
const KHI = `${PHIL}/altertums-und-kunstwissenschaften/kunsthistorisches-institut`;
const UFG = `${PHIL}/altertums-und-kunstwissenschaften/ur-und-fruehgeschichte-und-archaeologie-des-mittelalters`;

export const PHIL_PLACES: readonly Place[] = [
  brechtbauPlace("germanistik", "Deutsches Seminar, Fachschaft, Brechtbau-Bibliothek (1./2. OG)"),
  brechtbauPlace("anglistik", "Englisches Seminar, Helpdesk R. 555, Brechtbau-Bibliothek (1./2. OG)"),
  deptPlace(
    "philosophie",
    "alte-burse",
    "Alte Burse",
    "Philosophisches Seminar, Fachschaft, Präsenzbibliothek",
    tuebingen("Bursagasse 1", "72070"),
    `${PHILO}/studium/bibliothek/`,
    slots([1, 2, 3, 4, 5], "08:00", "20:00"),
  ),
  brechtbauPlace("romanistik", "Romanisches Seminar, Fachschaft, Brechtbau-Bibliothek (1./2. OG)"),
  deptPlace(
    "geschichte",
    "hegelbau",
    "Hegelbau",
    "Historisches Seminar, Fachschaft U8, Bibliotheken (2.–5. OG)",
    tuebingen("Wilhelmstraße 36"),
    `${HIST}/fachbereich/kontakt/`,
    slots([1, 2, 3, 4, 5], "08:00", "21:30"),
  ),
  brechtbauPlace("rhetorik", "Seminar für Allgemeine Rhetorik, Sekretariat R. 548, Brechtbau-Bibliothek"),
  brechtbauPlace("medienwissenschaft", "Institut für Medienwissenschaft, Brechtbau-Bibliothek (1./2. OG)"),
  deptPlace(
    "sprachwissenschaft",
    "keplerstrasse-2",
    "Keplerstraße 2",
    "Seminar für Sprachwissenschaft (Altes Oberschulamt), Dekanat Phil. Fak.",
    tuebingen("Keplerstraße 2"),
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/keplerstrasse-2/`,
  ),
  brechtbauPlace("sprachwissenschaft", "Fachschaftsraum R. 035, Brechtbau-Bibliothek (1./2. OG)"),
  deptPlace(
    "ethnologie",
    "schloss",
    "Schloss Hohentübingen",
    "Abteilung Ethnologie, Studienberatung R. 134, Bibliothek R. 129",
    tuebingen("Burgsteige 11", "72070"),
    `${ETHNO}/bibliothek/`,
    [
      ...slots([2], "14:00", "16:30"),
      ...slots([3], "12:15", "16:30"),
      ...slots([4], "11:30", "15:00"),
      ...slots([5], "11:00", "15:00"),
    ],
  ),
  deptPlace(
    "koreanistik",
    "wilhelmstrasse-133",
    "Wilhelmstraße 133",
    "Abteilung für Koreanistik, Fachbibliothek Koreanistik",
    tuebingen("Wilhelmstraße 133"),
    `${KOR}/abteilung/bibliothek/`,
    [...slots([1, 2, 4, 5], "09:00", "17:00"), ...slots([3], "10:00", "17:00")],
  ),
  deptPlace(
    "kunstgeschichte",
    "alte-burse",
    "Alte Burse",
    "Kunsthistorisches Institut, Fachschaft R. 117, Institutsbibliothek",
    tuebingen("Bursagasse 1", "72070"),
    `${KHI}/institut/institutsbibliothek/`,
    slots([1, 2, 3, 4, 5], "08:00", "20:00"),
  ),
  deptPlace(
    "ufg",
    "schloss",
    "Schloss Hohentübingen",
    "Institut für Ur- und Frühgeschichte, Fachschaft R. 214, Institutsbibliothek",
    tuebingen("Burgsteige 11", "72070"),
    `${UFG}/institut/bibliothek/`,
    slots([1, 2, 3, 4, 5], "08:00", "18:00"),
  ),
  brechtbauPlace("neuphilologie", "Fachbereich Neuphilologie, Brechtbau-Bibliothek (1./2. OG)"),
];

export const PHIL_PORTALS: readonly Portal[] = [
  brechtbauPortal("germanistik"),
  brechtbauPortal("anglistik"),
  deptPortal(
    "philosophie",
    "bibliothek",
    "Bibliothek Philosophie",
    "Alte Burse, Bursagasse 1 · Präsenzbibliothek",
    `${PHILO}/studium/bibliothek/`,
  ),
  brechtbauPortal("romanistik"),
  deptPortal(
    "geschichte",
    "bibliothek",
    "Bibliotheken im Hegelbau",
    "Wilhelmstraße 36, 2.–5. OG · Mo–Fr 8:00–21:30",
    `${HIST}/fachbereich/kontakt/`,
  ),
  brechtbauPortal("rhetorik"),
  brechtbauPortal("medienwissenschaft"),
  brechtbauPortal("sprachwissenschaft"),
  deptPortal(
    "ethnologie",
    "bibliothek",
    "Ethnologie-Bibliothek",
    "Schloss Hohentübingen, Raum 129",
    `${ETHNO}/bibliothek/`,
  ),
  deptPortal(
    "koreanistik",
    "bibliothek",
    "Fachbibliothek Koreanistik",
    "Wilhelmstraße 133",
    `${KOR}/abteilung/bibliothek/`,
  ),
  deptPortal(
    "kunstgeschichte",
    "bibliothek",
    "Institutsbibliothek Kunstgeschichte",
    "Alte Burse, Bursagasse 1 · Präsenzbibliothek",
    `${KHI}/institut/institutsbibliothek/`,
  ),
  deptPortal(
    "ufg",
    "bibliothek",
    "Institutsbibliothek UFG",
    "Schloss Hohentübingen · Präsenzbibliothek",
    `${UFG}/institut/bibliothek/`,
  ),
  brechtbauPortal("neuphilologie"),
];
