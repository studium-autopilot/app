/**
 * Buildings and portals for Politikwissenschaft, Soziologie, Erziehungswissenschaft, EKW,
 * Sportwissenschaft, Evangelische Theologie and Rechtswissenschaft (Jura).
 */
import type { Place, Portal } from "../types";
import { EVTHEOL, JURA, MAPS, WISOPOL_BIB_HOURS, WISO_SOZ, deptPlace, deptPortal, slots, tuebingen } from "./helpers";

const WISOPOL_HOURS = slots([1, 2, 3, 4, 5], "09:00", "20:00");

export const WISO_OTHER_PLACES: readonly Place[] = [
  // Politikwissenschaft
  deptPlace(
    "politikwissenschaft",
    "melanchthonstrasse-36",
    "Melanchthonstraße 36",
    "Institut für Politikwissenschaft, Studienfachberatung, Fachschaft",
    tuebingen("Melanchthonstraße 36"),
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/melanchthonstrasse-36/`,
  ),
  deptPlace(
    "politikwissenschaft",
    "mohlstrasse-36",
    "Mohlstraße 36",
    "WiSoPol-Bibliothek (1. und 2. OG)",
    tuebingen("Mohlstraße 36"),
    WISOPOL_BIB_HOURS,
    WISOPOL_HOURS,
  ),

  // Soziologie
  deptPlace(
    "soziologie",
    "hegelbau",
    "Hegelbau",
    "Institut für Soziologie, Studienfachberatung, Fachschaft",
    tuebingen("Wilhelmstraße 36"),
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/hegelbau/`,
  ),
  deptPlace(
    "soziologie",
    "mohlstrasse-36",
    "Mohlstraße 36",
    "WiSoPol-Bibliothek (Bestand Soziologie im 2. OG)",
    tuebingen("Mohlstraße 36"),
    WISOPOL_BIB_HOURS,
    WISOPOL_HOURS,
  ),

  // Erziehungswissenschaft
  deptPlace(
    "erziehungswissenschaft",
    "muenzgasse-26",
    "Institut für Erziehungswissenschaft",
    "Geschäftsführung, Studienfachberatung, Abteilungen, Fachschaft",
    tuebingen("Münzgasse 26", "72070"),
    `${MAPS}/karte-d-altstadt/muenzgasse-11/`,
  ),
  deptPlace(
    "erziehungswissenschaft",
    "alte-aula",
    "Alte Aula (Bibliothek IfE)",
    "Bibliothek der Institute für Erziehungswissenschaft",
    tuebingen("Münzgasse 30", "72070"),
    `${WISO_SOZ}/erziehungswissenschaft/bibliothek/`,
    slots([1, 2, 3, 4, 5], "09:00", "20:30"),
  ),
  deptPlace(
    "erziehungswissenschaft",
    "tuese",
    "Tübingen School of Education (TüSE)",
    "Info- und Beratungszentrum Lehramt, Geschäftsstelle TüSE",
    tuebingen("Wilhelmstraße 31"),
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/wilhelmstrasse-31/`,
  ),

  // EKW
  deptPlace(
    "ekw",
    "schloss",
    "Ludwig-Uhland-Institut (Schloss)",
    "LUI, Seminarräume, Studienfachberatung, LUI-Bibliothek",
    tuebingen("Burgsteige 11", "72070"),
    `${WISO_SOZ}/empirische-kulturwissenschaft/institut/bibliothek/`,
    [...slots([1, 2, 3, 4], "08:00", "19:00"), ...slots([5], "08:00", "16:00")],
  ),

  // Sportwissenschaft
  deptPlace(
    "sportwissenschaft",
    "wilhelmstrasse-124",
    "Institut für Sportwissenschaft",
    "Sportstätten, Bibliothek IfS (1. OG, Räume 50–53), Fachschaft",
    tuebingen("Wilhelmstraße 124"),
    `${WISO_SOZ}/sportwissenschaft/institut/bibliothek/`,
    [...slots([1, 2, 3, 4], "09:00", "18:00"), ...slots([5], "09:00", "13:30")],
  ),
  deptPlace(
    "sportwissenschaft",
    "alberstrasse-27",
    "Universitätssporthalle",
    "Sporthalle, Kraftraum, Kletterturm, Seminarraum 101",
    tuebingen("Alberstraße 27"),
    `${MAPS}/karte-c-sand-aussenbereiche-innenstadt/alberstrasse-27/`,
  ),
  deptPlace(
    "sportwissenschaft",
    "sand-14",
    "Sand 14",
    "Verwaltung des IfS, Praktikumsbüro, Seminare",
    tuebingen("Sand 14", "72076"),
    `${WISO_SOZ}/sportwissenschaft/institut/newsfullview-aktuelles/article/umzug-in-das-gebaeude-sand-14/`,
  ),
  deptPlace(
    "sportwissenschaft",
    "waechterstrasse-67",
    "Wächterstraße 67",
    "Büros des IfS, Auslandsstudium",
    tuebingen("Wächterstraße 67"),
    `${WISO_SOZ}/sportwissenschaft/institut/newsfullview-aktuelles/article/umzug-in-das-gebaeude-sand-14/`,
  ),

  // Evangelische Theologie
  deptPlace(
    "evtheol",
    "theologicum",
    "Theologicum",
    "Evangelisch-Theologische Fakultät, Dekanat, Studiendekanat, Bibliothek",
    tuebingen("Liebermeisterstraße 12–16", "72076"),
    `${EVTHEOL}/fakultaet/bibliothek/oeffnungszeiten/`,
    [...slots([1, 2, 3, 4, 5], "08:00", "22:00"), ...slots([6], "08:30", "15:30")],
  ),

  // Jura
  deptPlace(
    "jura",
    "alte-physik",
    "Alte Physik",
    "Juristische Fakultät, Juristisches Seminar, PC-Pool, Freie Fachschaft",
    tuebingen("Gmelinstraße 6", "72076"),
    `${JURA}/einrichtungen/juristisches-seminar/ueber-uns/oeffnungszeiten/`,
    [...slots([1, 2, 3, 4, 5], "09:00", "20:00"), ...slots([6], "10:00", "16:00")],
  ),
  deptPlace(
    "jura",
    "seminar",
    "Juristisches Seminar",
    "Neue Aula: Bibliothek, Studienfachberatung, Prüfungsamt",
    tuebingen("Geschwister-Scholl-Platz"),
    `${JURA}/einrichtungen/juristisches-seminar/ueber-uns/oeffnungszeiten/`,
    [...slots([1, 2, 3, 4, 5], "08:00", "22:00"), ...slots([6], "08:00", "20:00"), ...slots([7], "10:00", "18:00")],
    ["stateExam"],
  ),
];

export const WISO_OTHER_PORTALS: readonly Portal[] = [
  deptPortal(
    "politikwissenschaft",
    "bibliothek",
    "WiSoPol-Bibliothek",
    "Mohlstraße 36, 1. und 2. OG · Bestand & Recherche",
    `${WISO_SOZ}/politikwissenschaft/bibliothek/`,
  ),
  deptPortal(
    "soziologie",
    "bibliothek",
    "WiSoPol-Bibliothek",
    "Mohlstraße 36, 2. OG · Bestand & Recherche",
    `${WISO_SOZ}/soziologie/bibliothek/`,
  ),
  deptPortal(
    "erziehungswissenschaft",
    "bibliothek",
    "Bibliothek Erziehungswissenschaft",
    "Alte Aula, Münzgasse 30 · Bestand & Ausleihe",
    `${WISO_SOZ}/erziehungswissenschaft/bibliothek/`,
  ),
  deptPortal(
    "ekw",
    "bibliothek",
    "LUI-Bibliothek",
    "Schloss (Burgsteige 11) · Bestand & Ausleihe",
    `${WISO_SOZ}/empirische-kulturwissenschaft/institut/bibliothek/`,
  ),
  deptPortal(
    "sportwissenschaft",
    "bibliothek",
    "Bibliothek Sportwissenschaft",
    "Wilhelmstraße 124, 1. OG · in den Semesterferien Mo–Do 10–13 Uhr",
    `${WISO_SOZ}/sportwissenschaft/institut/bibliothek/`,
  ),
  deptPortal(
    "evtheol",
    "bibliothek",
    "Bibliothek Theologicum",
    "Liebermeisterstraße 16 · Präsenzbibliothek & Ausleihe",
    `${EVTHEOL}/fakultaet/bibliothek/`,
  ),
  deptPortal(
    "jura",
    "bibliothek",
    "Juristisches Seminar",
    "Neue Aula & Alte Physik · Bibliothek & Datenbanken",
    `${JURA}/einrichtungen/juristisches-seminar/seminar/`,
  ),
];
