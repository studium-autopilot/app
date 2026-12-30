/**
 * Whom a new mail may go to, offered while the student types: the people of the mails loaded now and the offices of Kontakte. Read
 * from what is in memory anyway; the app keeps no address book.
 */
import type { Contact } from "@studium-autopilot/core";
import type { MailAddress, MailSummary } from "@studium-autopilot/uni";

const OFFERED = 4;

/** Addresses that send only: an answer to them reaches nobody. */
const NO_REPLY = /^(?:.*[._-])?(?:no-?reply|do-?not-?reply|mailer-daemon|postmaster)(?:[._-].*)?@/i;

const addressKey = (address: string) => address.trim().toLowerCase();

/** The people of the loaded mails, those written to or heard from most first, then the offices. */
export function knownPeople(
  mails: readonly MailSummary[],
  offices: readonly Contact[],
  own: readonly string[],
): MailAddress[] {
  const people = new Map<string, { address: MailAddress; weight: number }>();
  const leave = new Set(own.map(addressKey));
  const add = (address: MailAddress | null, weight: number) => {
    if (!address || NO_REPLY.test(address.address) || leave.has(addressKey(address.address))) return;
    const key = addressKey(address.address);
    const before = people.get(key);
    people.set(key, {
      // The mail says how they write their name; the first with one stays, the newest.
      address: before?.address.name ? before.address : address,
      weight: (before?.weight ?? 0) + weight,
    });
  };
  for (const mail of mails) {
    // Whom the student wrote to themself counts more than who wrote to them.
    if (mail.folder === "sent" || mail.folder === "drafts") for (const address of mail.to) add(address, 3);
    else add(mail.from, 1);
  }
  for (const office of offices) {
    for (const email of [office.email, ...office.hours.map((hours) => hours.email)])
      add(email ? { name: office.name, address: email } : null, 0);
    for (const person of office.people ?? [])
      add(person.email ? { name: person.name, address: person.email } : null, 0);
  }
  // Sorting keeps the order they came in where the weight is the same: the newest mail's people, then the offices.
  return [...people.values()].sort((a, b) => b.weight - a.weight).map(({ address }) => address);
}

/** Where the address being typed begins: behind the last separator that isn't inside a quoted name. */
function lastStart(field: string): number {
  let quoted = false;
  let start = 0;
  for (let i = 0; i < field.length; i++) {
    const c = field.charAt(i);
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === "," || c === ";")) start = i + 1;
  }
  return start;
}

/** What the student is typing at the field's end. */
export const typedLast = (field: string): string => field.slice(lastStart(field)).trim();

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[\s.@_,-]+/)
    .filter(Boolean);

/** Up to four people whose name or address has a word beginning with each word typed; none that the mail goes to already. */
export function suggestions(people: readonly MailAddress[], typed: string, chosen: readonly string[]): MailAddress[] {
  const wanted = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (typed.length < 2 || !wanted.length) return [];
  const taken = new Set(chosen.map(addressKey));
  return people
    .filter((person) => {
      if (taken.has(addressKey(person.address))) return false;
      const own = [...words(person.name ?? ""), ...words(person.address), person.address.toLowerCase()];
      return wanted.every((word) => own.some((part) => part.startsWith(word)));
    })
    .slice(0, OFFERED);
}

/** The field with the chosen person in place of what was typed, ready for the next one. */
export function withPerson(field: string, person: string): string {
  const before = field.slice(0, lastStart(field)).trimEnd();
  return `${before ? `${before} ` : ""}${person}, `;
}
