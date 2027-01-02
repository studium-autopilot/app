import {
  isOtherProgramme,
  isStateExam,
  listedProgramme,
  PROGRAMMES,
  programmeOf,
  type StudyProfile,
} from "@studium-autopilot/core";
import type { DeviceSettings } from "../../state/store";
import { count } from "../../ui/text";

type Request = DeviceSettings["programmeRequest"];

/** Whether the stored requested programme is now bundled in the app. */
function requestInApp(request: Request): boolean {
  return request !== null && listedProgramme(request.programme)?.inApp != null;
}

/** The row "Mein Studiengang fehlt" under the programmes, and the profile's programme on a device that didn't ask. */
export const OTHER_PROGRAMME_LABEL = "Mein Studiengang fehlt";

/**
 * The student's programme as Deine Angaben names it: the catalog's name, or for one the app doesn't have the student's own words
 * where this device asked for it (the request isn't synced), else the row's label.
 */
export function programmeName(profile: Pick<StudyProfile, "programme">, request: Request): string | undefined {
  if (isOtherProgramme(profile)) return request?.programme ?? OTHER_PROGRAMME_LABEL;
  return PROGRAMMES.find((p) => p.id === programmeOf(profile))?.name;
}

/**
 * Under the request's field and in Einstellungen: where the request is. `sends` is false in the Windows app, which has no
 * "Fehlt etwas?" (`offersSuggestions`) and so never sends it: there it says nothing rather than promise it goes out. Also
 * silent once the programme is bundled in the app or after a terminal refusal stopped automatic retries.
 */
export function requestState(request: Request, sends: boolean): string | null {
  if (!request || !sends || request.refused || requestInApp(request)) return null;
  return request.sent ? "Wunsch ist angekommen." : "Wunsch geht raus, sobald du online bist.";
}

/**
 * Studium's line for a programme the app doesn't have: what is missing and why, and where the request is. If an app update
 * brought the requested programme meanwhile, it points to Studiengang instead of claiming it is still missing or pending. The
 * pages that only the regulations fill are away (`ui/pages.ts`); the courses below it are all there is.
 */
export function otherProgrammeLine(request: Request, sends: boolean): string {
  if (request && requestInApp(request)) {
    // A Staatsexamen counts no ECTS.
    const counted = isStateExam(listedProgramme(request.programme)?.inApp ?? "") ? "Leistungen" : "Module, Noten, ECTS";
    return `${request.programme} ist jetzt in der App. Wähle ihn über „Studiengang ändern“ aus, dann hast du auch ${counted} und Lernplan.`;
  }
  const missing = request
    ? `${request.programme} ist noch nicht in der App.`
    : "Dein Studiengang ist noch nicht in der App.";
  const state = requestState(request, sends);
  return `${missing} Module, Noten, ECTS und Lernplan folgen mit dem Studiengang.${state ? ` ${state}` : ""}`;
}

/** The Studiengang sheet's button that stores "Mein Studiengang fehlt": it says it sends only where the app does. */
export function missingProgrammeAction(sends: boolean): string {
  return sends ? "Senden" : "Übernehmen";
}

/** Under the field for the programme's name at the first start: where the name goes (`sends` as above) and what the app leaves out. */
export function missingProgrammeNote(sends: boolean): string {
  const without =
    "Bis er in der App ist, hast du Unterlagen, Termine, Karteikarten und Postfach, aber keine Module, Noten und ECTS.";
  return sends ? `Geht ohne deinen Namen an den Entwickler, sobald du online bist. ${without}` : without;
}

/** The programme picker (`ProgrammePicker`): its field, a programme the app has, and what it says when the list ends or is empty. */
export const PROGRAMME_SEARCH_PLACEHOLDER = "Studiengang suchen";
/** The field under "Mein Studiengang fehlt", which searches more than the one above the app's programmes. */
export const ALL_PROGRAMMES_SEARCH_PLACEHOLDER = "Alle Studiengänge suchen";
export const IN_APP_META = "Schon in der App";

/** Under the matches the picker leaves out: typing more narrows them. */
export function programmeMoreText(more: number): string {
  return `Noch ${count(more, "Treffer", "Treffer")}: genauer suchen.`;
}

/** A programme picked as missing that the app has: no request, the student picks it in Studiengang. */
export function inAppText(name: string): string {
  return `${name} ist schon in der App.`;
}

/** Where the search over the app's programmes finds none; "Mein Studiengang fehlt" stands right under it. */
export function noProgrammeInAppText(query: string): string {
  return `Kein Studiengang in der App passt zu „${query.trim()}“.`;
}

/** Where nothing matches: the list has every programme of the university, so the name isn't one of them as typed. */
export function noProgrammeText(query: string): string {
  return `Kein Studiengang der Uni Tübingen passt zu „${query.trim()}“.`;
}
