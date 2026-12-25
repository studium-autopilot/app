/** What stands under the face, as entries of one form: when, beside it where or what changed, and what it is. */
import { plural, shortDate, time } from "../../../../ui/text";
import { extraKind } from "../blocks";
import type { Block, Day, Deadline, Door, News } from "../dayTypes";
import { doorShort, needsBuilding } from "../door";

/** Amber for what differs or is due soon, red for an exam; the rest in the text colours, `quiet` for what isn't there. */
export type EntryTone = "neutral" | "quiet" | "warn" | "bad";

export interface Note {
  text: string;
  tone: EntryTone;
}

export interface Entry {
  key: string;
  /** The piece of the ring it stands for, by its colour there; null for nothing. */
  mark: { colour: string | null; hollow: boolean };
  /** "16:15", "Di", "Mi 18.11.", "noch 4 Tage" */
  when: string;
  tone: EntryTone;
  /** Beside it, longest first: the first that fits is drawn, and where none does the longest stands under the name. */
  beside: readonly string[];
  besideTone: EntryTone;
  name: string;
  off: boolean;
  notes: readonly Note[];
  label: string;
  open?: () => void;
}

export interface EntryColours {
  amber: string;
  exam: string;
}

/** So many changes of the timetable stand by name; what is over them is counted, or the deadline would leave the first screen. */
const NEWS = 4;
/** More entries than this stand in four rows and more. */
export const CROWD = 6;

const comma = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");
/** Texts from the app's lists part with a dot; here the commas of a sentence. */
const sentence = (text: string) => text.replace(/\s·\s/g, ", ");

const NO_BREAK = String.fromCharCode(0xa0);

/** "Hörsaal 21", "Raum 037", "online"; a number never starts a line without its word. */
export const doorName = ({ label, number }: Door) => (label ? `${label}${NO_BREAK}${number}` : number);

/** The old room's building, only where the class moved to another. */
const otherBuilding = ({ before, door }: Block) => (before?.building !== door?.building ? before?.building : null);

/** What a class differs in from its usual week, in the order of its weight. */
export function changesOf(block: Block): Note[] {
  const moved = block.before && `statt ${comma(doorName(block.before), otherBuilding(block))}`;
  const state = block.off ? "" : comma(block.state, moved, block.was);
  return [
    ...(state ? [{ text: state, tone: block.exam ? ("neutral" as const) : ("warn" as const) }] : []),
    ...(block.chat ? [{ text: block.chat, tone: "quiet" as const }] : []),
    ...(block.unsure ? [{ text: "je nach Gruppe", tone: "quiet" as const }] : []),
  ];
}

/** A tutorial or an exercise beside its lecture has the same name: what it is stands under it. */
const kindNote = (block: Block): Note[] => {
  const kind = extraKind(block);
  return kind ? [{ text: kind, tone: "quiet" }] : [];
};

function roomsOf({ door, place }: Block): string[] {
  if (!door) return place ? [place] : [];
  const whole = comma(doorShort(door), door.building);
  return needsBuilding(door) ? [whole] : [whole, doorShort(door)];
}

/** What fell out today stands under a lead of another day too, and says that it was today. */
const wasToday = (block: Block, day: Day) => day.away > 0 && !day.blocks.some((item) => item.key === block.key);

function blockEntry(block: Block, day: Day, { amber }: EntryColours): Entry {
  const runs = day.away === 0 && block.start <= day.minute && !block.off;
  const start = !block.timed
    ? shortDate(day.date, day.today)
    : runs && block.ends
      ? `bis ${time(block.end)}`
      : time(block.start);
  const today = wasToday(block, day);
  return {
    key: block.key,
    mark: { colour: block.off ? amber : block.colour, hollow: block.off },
    when: today ? "heute" : start,
    tone: block.off ? "warn" : "neutral",
    beside: block.off ? [today ? `${start} fällt aus` : "fällt aus"] : roomsOf(block),
    besideTone: block.off ? "warn" : "neutral",
    name: block.name,
    off: block.off,
    notes: [...kindNote(block), ...changesOf(block)],
    label: block.spoken,
    open: block.open,
  };
}

/** The class after a break, with its date: there it stands among the days to come and not in the face. */
function backEntry(lead: Block, day: Day, colours: EntryColours): Entry {
  const [room] = roomsOf(lead);
  return {
    ...blockEntry(lead, day, colours),
    when: shortDate(day.date, day.today),
    ...(lead.exam ? { tone: "bad" as const, besideTone: "bad" as const } : {}),
    beside: lead.timed ? [time(lead.start)] : [],
    notes: [...(room ? [{ text: room, tone: "quiet" as const }] : []), ...kindNote(lead), ...changesOf(lead)],
  };
}

/** The changes the day's own entries don't show already, soonest first, a count of what is over `NEWS`, and ILIAS's. */
function newsEntries(day: Day, shown: readonly Block[], { amber }: EntryColours): Entry[] {
  const told = new Set(shown.filter((block) => block.state && !wasToday(block, day)).map((block) => block.name));
  const news = day.news.filter((item) => item.more || item.date !== day.date || !told.has(item.name));
  const fits = news.length <= NEWS ? news : news.slice(0, NEWS - 1);
  const rest = news.length - fits.length;
  const changed = (over: Pick<Entry, "key" | "when" | "beside" | "name" | "label"> & Partial<Entry>): Entry => ({
    mark: { colour: amber, hollow: true },
    tone: "warn",
    besideTone: "warn",
    off: false,
    notes: [],
    ...(day.changes ? { open: day.changes.open } : {}),
    ...over,
  });
  const ilias = day.changes?.ilias ?? 0;
  return [
    ...fits.map((item) => changed(newsWords(item))),
    ...(rest
      ? [
          changed({
            key: "rest",
            when: String(rest),
            beside: ["weitere"],
            name: "Änderungen",
            label: `${rest} weitere Änderungen`,
          }),
        ]
      : []),
    ...(ilias
      ? [
          changed({
            key: "ilias",
            when: String(ilias),
            beside: [plural(ilias, "Änderung", "Änderungen")],
            name: "in ILIAS",
            label: `${ilias} ${plural(ilias, "Änderung", "Änderungen")} in ILIAS`,
          }),
        ]
      : []),
  ];
}

const newsWords = ({ key, when, word, name, off, more }: News) => ({
  key,
  when,
  beside: [word],
  name,
  off,
  notes: more ? [{ text: more, tone: "quiet" as const }] : [],
  label: comma(`${when} ${name} ${word}`, more),
});

function dueEntry(due: Deadline, what: string | null, tone: "warn" | "bad", colour: string, today: string): Entry {
  // A window's own words ("läuft · bis Fr 20.11. · 12:00"): what it does now stands under its name, its end above it.
  const [state = "", end, ...rest] = due.when.split(/\s·\s/);
  const window = /^(läuft|öffnet)/.test(state) && end !== undefined;
  // A guess stands under the name, as every entry's does.
  const at = window ? comma(...rest.filter((word) => word !== due.guess)) : due.at;
  return {
    key: `${what ?? ""}${due.date}${due.title}`,
    mark: { colour, hollow: false },
    when: window ? end : shortDate(due.date, today),
    tone,
    beside: at ? [at] : [],
    besideTone: tone,
    name: due.title,
    off: false,
    notes: [{ text: comma(window ? state : due.distance, due.guess), tone: "quiet" }],
    label: `${what ? `${what}: ` : ""}${due.title}, ${sentence(due.when)}`,
    open: due.open,
  };
}

const absent = (what: string, value: string, sub?: string, open?: () => void): Entry => ({
  key: what,
  mark: { colour: null, hollow: true },
  when: what,
  tone: "quiet",
  beside: [],
  besideTone: "quiet",
  name: "",
  off: false,
  notes: [value, ...(sub ? [sub] : [])].map((text) => ({ text, tone: "quiet" })),
  label: comma(`${what}: ${value}`, sub),
  ...(open ? { open } : {}),
});

/**
 * The rest of the drawn day and what changed on others; then what is due and written. In a break one group, by its dates. On a
 * `low` phone a full day's changes on other days go last, or the next deadline would lie under the bar.
 */
export function entriesOf(day: Day, colours: EntryColours, low = false): Entry[][] {
  const { lead, deadline, exam, test, noExam, noDeadline } = day;
  const far = day.moment === "far";
  // What fell out today comes before the drawn day's own.
  const at = (block: Block) => block.start - (wasToday(block, day) ? 24 * 60 : 0);
  const blocks = [...day.beside, ...day.later].sort((a, b) => at(a) - at(b));
  const rest = blocks.map((block) => blockEntry(block, day, colours));
  const news = newsEntries(day, [...(lead ? [lead] : []), ...(far ? [] : blocks)], colours);
  const dated: { date: string; entry: Entry }[] = [];
  if (deadline)
    dated.push({ date: deadline.date, entry: dueEntry(deadline, "Nächste Frist", "warn", colours.amber, day.today) });
  if (far && lead) dated.push({ date: day.date, entry: backEntry(lead, day, colours) });
  if (exam) dated.push({ date: exam.date, entry: dueEntry(exam, "Nächste Prüfung", "bad", colours.exam, day.today) });
  if (test) dated.push({ date: test.date, entry: dueEntry(test, null, "bad", colours.exam, day.today) });
  if (far || test) dated.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const due = [
    ...dated.map(({ entry }) => entry),
    ...(deadline ? [] : [absent("Nächste Frist", noDeadline.value, noDeadline.sub)]),
    ...(noExam ? [absent("Nächste Prüfung", noExam.value, undefined, noExam.open)] : []),
  ];
  if (far) return [[...due, ...news]];
  return closed(low && rest.length + news.length + due.length > CROWD ? [rest, due, news] : [[...rest, ...news], due]);
}

/** Two groups that each leave half a row open stand as one. */
function closed(groups: Entry[][]): Entry[][] {
  const result: Entry[][] = [];
  for (const group of groups.filter((entries) => entries.length > 0)) {
    const last = result.at(-1);
    if (last && last.length % 2 === 1 && group.length % 2 === 1) last.push(...group);
    else result.push([...group]);
  }
  return result;
}
