/**
 * Buildings and portals for all 8 MathNat departments.
 */
import type { Place, Portal, WeeklySlot } from "../types";
import { MAPS, MNF, deptPlace, deptPortal, morgenstelleLibPortals, slots, tuebingen } from "./helpers";

const MATH_PHY_BIB_HOURS: readonly WeeklySlot[] = [
  ...slots([1, 2, 3, 4], "09:00", "19:00"),
  ...slots([5], "09:00", "18:30"),
];
const MATH_PHY_BIB_URL = `${MNF}/physik/bibliothek/`;

export const MATHNAT_PLACES: readonly Place[] = [
  // Informatik
  deptPlace(
    "informatik",
    "sand-14",
    "Sand 14",
    "Fachbereich Informatik, Fachbibliothek 1. OG, FSI",
    tuebingen("Sand 14", "72076"),
    `${MAPS}/karte-c-sand-aussenbereiche-innenstadt/sand-13-und-14/`,
  ),
  deptPlace(
    "informatik",
    "mvl-6",
    "Maria-von-Linden-Straße 6",
    "Fachbereich Informatik, Exzellenzcluster Maschinelles Lernen",
    tuebingen("Maria-von-Linden-Straße 6", "72076"),
    `${MAPS}/karte-c-sand-aussenbereiche-innenstadt/maria-von-linden-strasse-6/`,
  ),
  deptPlace(
    "informatik",
    "mvl-1",
    "Maria-von-Linden-Straße 1",
    "Tübingen AI Center / Cyber Valley",
    tuebingen("Maria-von-Linden-Straße 1", "72076"),
    `${MAPS}/karte-c-sand-aussenbereiche-innenstadt/maria-von-linden-strasse-1/`,
  ),

  // Psychologie
  deptPlace(
    "psychologie",
    "schleichstrasse-4",
    "Psychologisches Institut",
    "Alte Frauenklinik · Studienbüro, Fachschaft (Haupteingang Liebermeisterstraße)",
    tuebingen("Schleichstraße 4", "72076"),
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/schleichstrasse-4/`,
  ),

  // Biologie
  deptPlace(
    "biologie",
    "morgenstelle-28",
    "E-Bau (Biologie)",
    "Fachbereich Biologie, Studiendekanat E5A28, Fachschaft P32",
    tuebingen("Auf der Morgenstelle 28", "72076"),
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-28/`,
  ),

  // Physik
  deptPlace(
    "physik",
    "morgenstelle-14",
    "D-Bau (Physik)",
    "Fachbereich Physik, Fachschaft D3P33",
    tuebingen("Auf der Morgenstelle 14", "72076"),
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-14/`,
  ),
  deptPlace(
    "physik",
    "morgenstelle-10",
    "C-Bau (Mathematik & Physik)",
    "Fachbibliothek Mathematik und Physik im 4. Stock",
    tuebingen("Auf der Morgenstelle 10", "72076"),
    `${MATH_PHY_BIB_URL}allgemeine-informationen/`,
    MATH_PHY_BIB_HOURS,
  ),

  // Chemie
  deptPlace(
    "chemie",
    "morgenstelle-18",
    "A-Bau (Chemie)",
    "Fachbereich Chemie, Studienberatung, Fachschaft",
    tuebingen("Auf der Morgenstelle 18", "72076"),
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-18/`,
  ),

  // Mathematik
  deptPlace(
    "mathematik",
    "morgenstelle-10",
    "C-Bau (Mathematik)",
    "Fachbereich Mathematik, FBZ Raum C3P03, Fachbibliothek 4. Stock",
    tuebingen("Auf der Morgenstelle 10", "72076"),
    `${MATH_PHY_BIB_URL}allgemeine-informationen/`,
    MATH_PHY_BIB_HOURS,
  ),

  // Geographie
  deptPlace(
    "geographie",
    "ruemelinstrasse-19",
    "Geographisches Institut",
    "Studienfachberatung, Fachschaft, Bibliothek Geographie",
    tuebingen("Rümelinstraße 19–23", "72070"),
    `${MAPS}/karte-b-wilhelmstrasse-talkliniken/ruemelinstrasse-19-23/`,
  ),
  deptPlace(
    "geographie",
    "guz",
    "Geo- und Umweltforschungszentrum (GUZ)",
    "Fachbereichsverwaltung Geowissenschaften",
    tuebingen("Schnarrenbergstraße 94–96", "72076"),
    `${MAPS}/karte-a-morgenstelle/schnarrenbergstrasse-94-96/`,
  ),

  // Biochemie
  deptPlace(
    "biochemie",
    "morgenstelle-34",
    "IFIB (Biochemie)",
    "Interfakultäres Institut für Biochemie, Studienberatung, Fachschaft",
    tuebingen("Auf der Morgenstelle 34", "72076"),
    `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-32/`,
  ),
];

export const MATHNAT_PORTALS: readonly Portal[] = [
  deptPortal(
    "informatik",
    "bibliothek",
    "Fachbibliothek Informatik",
    "Sand 14, 1. OG · Service Mi 8:00–13:00 (Kartenzugang jederzeit)",
    `${MNF}/informatik/fachbereich/bibliothek/`,
  ),
  ...morgenstelleLibPortals("biologie"),
  deptPortal(
    "physik",
    "bibliothek",
    "Fachbibliothek Mathematik & Physik",
    "C-Bau, 4. Stock · Auf der Morgenstelle 10",
    MATH_PHY_BIB_URL,
  ),
  ...morgenstelleLibPortals("chemie"),
  deptPortal(
    "mathematik",
    "bibliothek",
    "Fachbibliothek Mathematik & Physik",
    "C-Bau, 4. Stock · Auf der Morgenstelle 10",
    MATH_PHY_BIB_URL,
  ),
  deptPortal(
    "mathematik",
    "urm",
    "URM Mathematik",
    "Übungsgruppen- und Klausurverwaltung",
    "https://urm.math.uni-tuebingen.de/",
  ),
  deptPortal(
    "geographie",
    "bibliothek",
    "Bibliothek Geographie",
    "Rümelinstraße 19–23 · Ausweichräume H604 & H306",
    `${MNF}/geowissenschaften/einrichtungen/bibliothek-geographie/`,
  ),
  // The PCB-Bib keeps the Geowissenschaften's books; the Fachbereich has no library of its own.
  ...morgenstelleLibPortals("geowissenschaften"),
  ...morgenstelleLibPortals("biochemie"),
];
