/**
 * Buildings and portals of `Kontakte & Orte`, as their pages said on the day in `source.checked`. Addresses come from the
 * university's site plans (Lagepläne), opening hours only where the building's own page gives them.
 */
import { DEPARTMENT_PLACES, DEPARTMENT_PORTALS } from "./departments";
import type { Place, Portal } from "./types";

const CHECKED = "2026-11-11";
/** The portals added after the design review. */
const ADDED = "2026-11-12";
const MAPS = "https://uni-tuebingen.de/universitaet/standort-und-anfahrt/lageplaene";
const WIWI =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-wirtschaftswissenschaft/wirtschaftswissenschaft";
const UB = "https://uni-tuebingen.de/einrichtungen/universitaetsbibliothek";
const ZDV = "https://uni-tuebingen.de/einrichtungen/zentrum-fuer-datenverarbeitung";

const weekdays = (days: readonly number[], start: number, end: number) =>
  days.map((weekday) => ({ weekday, start, end }));

export const PLACES: readonly Place[] = [
  {
    id: "nauklerstrasse-47",
    department: "wiwi",
    name: "Nauklerstraße 47",
    about: "Dekanat, BWL, Studienfachberatung, Fachschaft",
    address: { street: "Nauklerstraße 47", postcode: "72074", city: "Tübingen" },
    source: { url: `${MAPS}/karte-b-wilhelmstrasse-talkliniken/nauklerstrasse-47/`, checked: CHECKED },
  },
  {
    id: "mohlstrasse-36",
    department: "wiwi",
    name: "Mohlstraße 36",
    about: "VWL, Statistik, Fachbibliothek im 1. OG",
    address: { street: "Mohlstraße 36", postcode: "72074", city: "Tübingen" },
    // The Fachbibliothek's hours; its stacks are closed, the reading places in the 1. OG are open.
    hours: weekdays([1, 2, 3, 4, 5], 9 * 60, 20 * 60),
    source: { url: `${WIWI}/fb-wiwi/einrichtungen-wirtschaftswissenschaft/bibliothek/bibliothek/`, checked: CHECKED },
  },
  ...DEPARTMENT_PLACES,
  {
    id: "kupferbau",
    name: "Kupferbau",
    about: "Hörsaalgebäude",
    address: { street: "Hölderlinstraße 5", postcode: "72074", city: "Tübingen" },
    source: { url: `${MAPS}/karte-b-wilhelmstrasse-talkliniken/kupferbau/`, checked: CHECKED },
  },
  {
    id: "neue-aula",
    name: "Neue Aula",
    about: "Audimax, Hörsäle, Festsaal",
    address: { street: "Geschwister-Scholl-Platz", postcode: "72074", city: "Tübingen" },
    source: { url: `${MAPS}/karte-b-wilhelmstrasse-talkliniken/neue-aula/`, checked: CHECKED },
  },
  {
    id: "wilhelmstrasse-19",
    name: "Wilhelmstraße 19",
    about: "Studierendensekretariat, Prüfungsamt, Zentrale Studienberatung, BAföG-Info",
    address: { street: "Wilhelmstraße 19", postcode: "72074", city: "Tübingen" },
    source: { url: `${MAPS}/karte-b-wilhelmstrasse-talkliniken/wilhelmstrasse-19/`, checked: CHECKED },
  },
  {
    id: "universitaetsbibliothek",
    name: "Universitätsbibliothek",
    about: "Hauptgebäude",
    address: { street: "Wilhelmstraße 32", postcode: "72074", city: "Tübingen" },
    hours: [...weekdays([1, 2, 3, 4, 5], 8 * 60, 24 * 60), ...weekdays([6, 7], 10 * 60, 22 * 60)],
    source: { url: `${UB}/ueber-uns/oeffnungszeiten/`, checked: CHECKED },
  },
  {
    id: "hoersaalzentrum-morgenstelle",
    name: "Hörsaalzentrum Morgenstelle",
    about: "Hörsäle N1–N9",
    address: { street: "Auf der Morgenstelle 16", postcode: "72076", city: "Tübingen" },
    source: { url: `${MAPS}/karte-a-morgenstelle/auf-der-morgenstelle-16/`, checked: CHECKED },
  },
];

/** In the order of Obsidian's "Portale & Werkzeuge": the study's portals, the libraries, computing, life around the study. */
export const PORTALS: readonly Portal[] = [
  {
    id: "alma",
    name: "Alma",
    about: "Prüfungsanmeldung, Noten, Bescheinigungen",
    url: "https://alma.uni-tuebingen.de/",
    source: { url: "https://alma.uni-tuebingen.de/", checked: CHECKED },
  },
  {
    id: "ilias",
    name: "ILIAS",
    about: "Unterlagen der Lehrveranstaltungen",
    url: "https://ovidius.uni-tuebingen.de/",
    source: { url: "https://ovidius.uni-tuebingen.de/", checked: CHECKED },
  },
  {
    id: "bibliothek",
    name: "Universitätsbibliothek",
    about: "Katalog, E-Books, Datenbanken",
    url: `${UB}/`,
    source: { url: `${UB}/`, checked: CHECKED },
  },
  {
    id: "fachbibliothek",
    department: "wiwi",
    name: "Fachbibliothek WiWi",
    about: "Mohlstraße 36, 1. OG",
    url: `${WIWI}/fb-wiwi/einrichtungen-wirtschaftswissenschaft/bibliothek/bibliothek/`,
    source: { url: `${WIWI}/fb-wiwi/einrichtungen-wirtschaftswissenschaft/bibliothek/bibliothek/`, checked: ADDED },
  },
  ...DEPARTMENT_PORTALS,
  {
    id: "zdv",
    name: "ZDV für Studierende",
    about: "Drucken, Microsoft 365, Netzzugang",
    url: `${ZDV}/oft-gefragt/studierende/`,
    source: { url: `${ZDV}/oft-gefragt/studierende/`, checked: ADDED },
  },
  {
    id: "eduroam",
    name: "WLAN eduroam",
    about: "Einrichtung je Gerät",
    url: "https://uni-tuebingen.de/einrichtungen/zentrum-fuer-datenverarbeitung/dienstleistungen/netze/netzzugang/wlan-eduroam/",
    source: {
      url: "https://uni-tuebingen.de/einrichtungen/zentrum-fuer-datenverarbeitung/dienstleistungen/netze/netzzugang/wlan-eduroam/",
      checked: CHECKED,
    },
  },
  {
    id: "campus-software",
    name: "Campus-Software",
    about: "Software der Uni für Studierende",
    url: "https://campussoftware.zdv.uni-tuebingen.de/",
    source: { url: "https://campussoftware.zdv.uni-tuebingen.de/", checked: CHECKED },
  },
  {
    id: "studierendenwerk",
    name: "Studierendenwerk",
    about: "BAföG, Wohnen, Mensa",
    url: "https://www.my-stuwe.de/",
    source: { url: "https://www.my-stuwe.de/", checked: CHECKED },
  },
  {
    id: "semesterticket",
    name: "Semesterticket",
    about: "naldo, Deutschlandticket",
    url: "https://uni-tuebingen.de/studium/rund-ums-studium/semesterticket/",
    source: { url: "https://uni-tuebingen.de/studium/rund-ums-studium/semesterticket/", checked: CHECKED },
  },
  {
    id: "hochschulsport",
    name: "Hochschulsport",
    about: "Kurse, Anmeldung, Fitnesshalle",
    url: "https://uni-tuebingen.de/einrichtungen/zentrale-einrichtungen/hochschulsport/home/",
    source: {
      url: "https://uni-tuebingen.de/einrichtungen/zentrale-einrichtungen/hochschulsport/home/",
      checked: ADDED,
    },
  },
  {
    id: "fremdsprachenzentrum",
    name: "Fremdsprachenzentrum",
    about: "Sprachkurse",
    url: "https://uni-tuebingen.de/international/sprachen-lernen/fremdsprachen-lernen/",
    source: { url: "https://uni-tuebingen.de/international/sprachen-lernen/fremdsprachen-lernen/", checked: ADDED },
  },
];
