import {
  groupSlots,
  weekday,
  type Address,
  type Audience,
  type BerlinTime,
  type Contact,
  type HoursKind,
  type OfficeHours,
  type Person,
} from "@studium-autopilot/core";
import { joinParts, time, typeset, weeklyHours } from "../../ui/text";

/**
 * A number stays with its word, as a module code does: "Wilhelmstraße 19", "Raum 3.25", "Microsoft 365", "1. OG". A narrow
 * tile broke "Wilhel-/mstraße 19" and left the number alone on the next line.
 */
export function keepNumbers(text: string): string {
  return text.replace(/([^,]) (?=[^\s·]*\d)/g, "$1\u00a0").replace(/(\d\.) (?=\S)/g, "$1\u00a0");
}

/**
 * A caption for a row's meta line, which `Txt` doesn't set itself when states share the line: German soft hyphens
 * ("Nach-teils-aus-gleich") so iOS doesn't pick its own points, numbers kept with their word.
 */
export const caption = (text: string): string => typeset(keepNumbers(text));

/**
 * When an office is open today, for its folded row on a phone: "jetzt bis 12:00" while it is, "heute ab 14:30" before (the
 * earliest still to come), "telefonisch" where that is the way; null when nothing is left today.
 */
export function todayLabel(contact: Contact, now: BerlinTime): string | null {
  const today = weekday(now.date);
  let later: { start: number; phone: boolean } | null = null;
  for (const hours of contact.hours) {
    if (hours.kind === "mail") continue;
    const phone = hours.kind === "phone" ? " telefonisch" : "";
    for (const group of groupSlots(hours.slots).filter((g) => g.weekdays.includes(today))) {
      if (group.end !== undefined && group.start <= now.minute && now.minute < group.end)
        return `jetzt${phone} bis ${time(group.end)}`;
      if (group.start > now.minute && (!later || group.start < later.start))
        later = { start: group.start, phone: Boolean(phone) };
    }
  }
  return later ? `heute${later.phone ? " telefonisch" : ""} ab ${time(later.start)}` : null;
}

export const HOURS_WORD: Readonly<Record<HoursKind, string>> = {
  appointment: "Mit Termin",
  walkIn: "Ohne Termin",
  office: "Sprechstunde",
  phone: "Telefonisch",
  counter: "Service Point",
  meeting: "Treffen",
  mail: "Sprechstunde",
};

const AUDIENCE_WORD: Readonly<Record<Audience, string>> = {
  bachelor: "Bachelor",
  master: "Master",
  teaching: "Lehramt",
};

/**
 * The label of a group of hours: how they work ("Mit Termin"), and whom they are for where the card shows several groups for
 * different degrees (a Lehramt student sees the Studierendensekretariat's Bachelor and Master hours).
 */
export function hoursLabel(hours: OfficeHours, audiences: boolean): string {
  if (!audiences || !hours.audience) return HOURS_WORD[hours.kind];
  const who = AUDIENCE_WORD[hours.audience];
  return hours.kind === "office" ? who : `${who}, ${HOURS_WORD[hours.kind].toLowerCase()}`;
}

/** Whether the card names the audience of its hours: more than one shown group is meant for one. */
export function showsAudiences(hours: readonly OfficeHours[]): boolean {
  return hours.filter((h) => h.audience).length > 1;
}

export interface SlotLine {
  text: string;
  /**
   * Where the line stands today: open right now, still to come today (or a meeting without an end), or neither (another day,
   * or today's hours are over): only the first two are highlighted, so the accent never points at a closed door.
   */
  state: "now" | "today" | null;
}

/** The times, one line per group of days with the same hours ("Di, Mi 10:00–12:00"); mail hours have none. */
export function slotLines(hours: OfficeHours, now: BerlinTime): SlotLine[] {
  if (hours.kind === "mail") return [{ text: "nach Anmeldung per E-Mail", state: null }];
  const today = weekday(now.date);
  return groupSlots(hours.slots).map((group) => {
    const text = weeklyHours(group.weekdays, group.start, group.end);
    if (!group.weekdays.includes(today)) return { text, state: null };
    if (group.end === undefined || now.minute < group.start) return { text, state: "today" };
    return { text, state: now.minute < group.end ? "now" : null };
  });
}

/** The word after a highlighted line. */
export const SLOT_WORD = { now: "jetzt", today: "heute" } as const;

/** What else the page says about these hours: where, who, also online, the number to call, that the counter gives no advice. */
export function hoursDetail(hours: OfficeHours): string {
  return joinParts(
    ...[
      hours.room ?? "",
      // "Mi Stoppel" stays on one line: a day and its name read as one.
      (hours.who ?? "")
        .split(", ")
        .map((part) => part.replace(/ /g, "\u00a0"))
        .join(", "),
      hours.online ? "oder online" : "",
      hours.kind === "phone" ? (hours.phone ?? "") : "",
      hours.kind === "counter" ? "Abgabe und Abholung, keine Beratung" : "",
    ].map(keepNumbers),
  );
}

/** About how many lines a contact's card takes (head, hours, people, address, buttons): to balance the iPad's columns. */
export function contactLines(contact: Contact): number {
  // Measured on the iPad (r2 shots, 12.11.): a card without hours or people is about 8.5 lines (padding, head, address, one row
  // of buttons); each hours line adds one, each further group of hours a gap, a person 2.3 (plus 1.5 with a phone link), a
  // second row of buttons 2.
  const groups = contact.hours.map(
    (h) => (h.kind === "mail" ? 1 : groupSlots(h.slots).length) + (hoursDetail(h) ? 1 : 0),
  );
  const actions = contactActions(contact);
  const buttons = 1 + [actions.booking, actions.email, actions.phone].filter(Boolean).length;
  const hours = groups.reduce((sum, lines) => sum + lines, 0) + 0.4 * Math.max(0, groups.length - 1);
  const people = (contact.people ?? []).reduce((sum, person) => sum + 2.3 + (person.phone ? 1.5 : 0), 0);
  return 8.5 + hours + people + (buttons > 3 ? 2 : 0);
}

/** "Nauklerstraße 47, Büro 113" */
export function addressLine(address: Address, room?: string): string {
  return keepNumbers(room ? `${address.street}, ${room}` : address.street);
}

const placeQuery = (address: Address): string =>
  encodeURIComponent(`${address.street}, ${address.postcode} ${address.city}`);

/**
 * A map at the address in the browser. iOS and the web: Apple Maps, which on an iPhone or iPad opens the Maps app. Android
 * (`os`, `Platform.OS`): Google Maps, for a phone where no map app takes the address (`openAddress`).
 */
export function mapsUrl(address: Address, os = "ios"): string {
  return os === "android"
    ? `https://www.google.com/maps/search/?api=1&query=${placeQuery(address)}`
    : `https://maps.apple.com/?address=${placeQuery(address)}`;
}

/** What a screen reader says a tap on the address does: Android names no Apple app. */
export const mapsHint = (os = "ios"): string =>
  os === "android" ? "Öffnet die Adresse in Karten" : "Öffnet Apple Karten";

/**
 * Opens the address where a student on that platform looks for it. Android asks for the student's map app (`geo:`) and opens
 * `mapsUrl` only when no app takes it (`open` rejects then); iOS and the web open `mapsUrl` as they always did.
 */
export async function openAddress(
  address: Address,
  os: string,
  open: (url: string) => Promise<unknown>,
): Promise<void> {
  if (os === "android") {
    try {
      await open(`geo:0,0?q=${placeQuery(address)}`);
      return;
    } catch {
      // No map app on this phone: the browser's map below.
    }
  }
  await open(mapsUrl(address, os));
}

export const mailUrl = (email: string): string => `mailto:${email}`;

/** "tel:+4970712976415" from "+49 7071 29-76415". */
export const telUrl = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** The card's actions: where to book (the first shown hours that have it), whom to write, whom to call. */
export function contactActions(contact: Contact): {
  booking: string | null;
  email: string | null;
  phone: string | null;
} {
  return {
    booking: contact.hours.find((h) => h.booking)?.booking ?? null,
    email: contact.hours.find((h) => h.email)?.email ?? contact.email ?? null,
    phone: contact.phone ?? contact.hours.find((h) => h.kind === "phone")?.phone ?? null,
  };
}

export interface PersonLink {
  url: string;
  label: string;
}

export interface PersonPhoneLink extends PersonLink {
  /** Phone number with non-breaking spaces so narrow cards never split digits across lines. */
  display: string;
}

export interface PersonActions {
  /** Role and room shown under the person's name. */
  meta: string;
  email: PersonLink | null;
  phone: PersonPhoneLink | null;
}

/** What a person's row shows and opens: role/room metadata, mail link and callable phone link. */
export function personActions(person: Person): PersonActions {
  return {
    meta: keepNumbers(joinParts(person.role, person.room)),
    email: person.email ? { url: mailUrl(person.email), label: `E-Mail an ${person.name}` } : null,
    phone: person.phone
      ? {
          display: keepNumbers(person.phone),
          url: telUrl(person.phone),
          label: `${person.name} anrufen, ${person.phone}`,
        }
      : null,
  };
}
