/**
 * Kontakte & Orte: the offices a student of the Fachbereich turns to, the buildings they look for and the university's portals.
 * Public facts from the university's own pages; every entry names the page it comes from and the day someone checked it there.
 * The app bundles them (`directory.ts`): a new file in the public central data needs Philip's OK.
 */
import type { Degree } from "../study/catalog/registry";
import type { IsoDate } from "../time/isoDate";

/** The page a fact was read from, and the day it was checked there. */
export interface Source {
  url: string;
  checked: IsoDate;
}

export interface Address {
  /** "Nauklerstraße 47" */
  street: string;
  postcode: string;
  city: string;
}

/** One weekday's hours: ISO weekday (1 = Monday), minutes after midnight; no end for a meeting that starts at a time. */
export interface WeeklySlot {
  weekday: number;
  start: number;
  end?: number;
}

/**
 * How the hours work: book first (`appointment`), come by (`walkIn`), a Sprechstunde the page names without saying either
 * (`office`), by phone (`phone`), a counter for handing in and picking up, without advice (`counter`), an open meeting
 * (`meeting`), or no hours but a request by mail (`mail`).
 */
export type HoursKind = "appointment" | "walkIn" | "office" | "phone" | "counter" | "meeting" | "mail";

/** Whom a group of hours is for, where the page splits them; the app names it only where several groups show. */
export type Audience = "bachelor" | "master" | "teaching";

export interface OfficeHours {
  kind: HoursKind;
  slots: readonly WeeklySlot[];
  /** The degrees these hours are for; absent: everyone. */
  for?: readonly Degree[];
  audience?: Audience;
  /** Where, when it isn't the contact's address alone ("Raum 027", "Mohlstraße 36, Raum E02"). */
  room?: string;
  /** Who holds these hours, as the page names them ("Di Hann, Mi Stoppel, Do Goletz"). */
  who?: string;
  /** Also online (Zoom) besides the room. */
  online?: boolean;
  /** Where to book an appointment. */
  booking?: string;
  /** The address for `mail`, or a different one for these hours. */
  email?: string;
  /** The number for `phone`. */
  phone?: string;
}

/** A named person the page lists for the student to write to. */
export interface Person {
  name: string;
  /** As the page says it ("Leitung"). */
  role?: string;
  email?: string;
  phone?: string;
  room?: string;
  for?: readonly Degree[];
}

export interface Contact {
  id: string;
  /** The department whose students this is for (`wiwi`: the Fachbereich's offices and pages); absent: the university's, for everyone. */
  department?: string;
  /** The degrees this is for; absent: everyone's. */
  for?: readonly Degree[];
  name: string;
  /** What a student comes here for, a few words. */
  about: string;
  /** Absent where the office names no building to visit (a state office that answers by phone). */
  address?: Address;
  /** Building part, floor or room of the office ("3. OG", "Büro 113"). */
  room?: string;
  hours: readonly OfficeHours[];
  people?: readonly Person[];
  email?: string;
  phone?: string;
  web: string;
  source: Source;
}

export interface Place {
  id: string;
  /** The department whose students this is for (`wiwi`: the Fachbereich's offices and pages); absent: the university's, for everyone. */
  department?: string;
  /** The degrees this is for; absent: everyone's. */
  for?: readonly Degree[];
  name: string;
  about: string;
  address: Address;
  /** Opening hours, where the page gives them. */
  hours?: readonly WeeklySlot[];
  source: Source;
}

/** A portal, or a page of the Fachbereich or the university a student reads about their studies. */
export interface Portal {
  id: string;
  /** The department whose students this is for (`wiwi`: the Fachbereich's offices and pages); absent: the university's, for everyone. */
  department?: string;
  name: string;
  about: string;
  url: string;
  /** Only for these degrees (the Fachbereich's FAQ for Bachelor or Master); none: for everyone. */
  for?: readonly Degree[];
  /**
   * What of a student's plan is only in this portal, which the app doesn't read: their lectures (`timetable`) or the university's
   * exam dates and registration (`exams`), or most of their courses' files (`documents`). The app's own lists then say so, since an
   * empty day isn't a free one.
   */
  holds?: "timetable" | "exams" | "documents";
  /**
   * In a degree two universities run together, `holds` is only the other one's share; the rest is in Alma and ILIAS. `name`: that
   * university; `also`: what else Alma may not have; `unsure`: no public page says whether Alma has the share too.
   */
  partner?: { name: string; also?: string; unsure?: true };
  source: Source;
}

export interface CampusDirectory {
  contacts: readonly Contact[];
  places: readonly Place[];
  /** "Studium & Beratung": the Fachbereich's pages for starting and organising the studies, and the university's advice pages. */
  links: readonly Portal[];
  portals: readonly Portal[];
}
