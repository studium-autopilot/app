/** The few loose things under the board, all in one form: what counts, large, and what it is under it. */
import { count, dayOfMonth, joinParts, minutes, monthShort, weekdayShort } from "../../../../ui/text";
import { NOT_LOADED } from "../../emptyTiles";
import { hours } from "../blocks";
import type { Day, Deadline } from "../dayTypes";

export interface Loose {
  key: string;
  value: string;
  unit?: string;
  label: string;
  sub?: string;
  tone: "warn" | "bad" | "text" | "muted";
  open?: () => void;
  spoken: string;
}

const dateOf = ({ date }: Deadline) => `${dayOfMonth(date)}. ${monthShort(Number(date.slice(5, 7)))}`;

/** "Mi, in 2 Tagen, 12:00"; a window's own words where it runs or hasn't opened ("läuft, bis Fr 20.11., 12:00"). */
export function whenOf({ date, when: whole }: Deadline): string {
  const parts = whole.split(/\s*·\s*/);
  return (/^(läuft|öffnet)/.test(whole) ? parts : [weekdayShort(date), ...parts.slice(1)]).join(", ");
}

/** What the app hasn't loaded yet, said once and not in every place it is missing. */
function notLoaded({ noDeadline, noExam, deadline, exam, learn }: Day): string[] {
  const parts = [
    !deadline && noDeadline.value === NOT_LOADED ? "Fristen" : null,
    !exam && noExam?.value === NOT_LOADED ? "Prüfungen" : null,
    learn?.value === NOT_LOADED ? "Lernplan" : null,
  ].filter((part) => part !== null);
  return parts.length > 1 ? parts : [];
}

/** An interim test of this week, the next deadline and the next exam, by their days. */
export function dated(day: Day): Loose[] {
  const { deadline, noDeadline, exam, noExam, test } = day;
  const missing = notLoaded(day);
  const items: Loose[] = [];
  const add = (key: string, tone: "warn" | "bad", kind: string | null, item: Deadline) =>
    items.push({
      key,
      tone,
      value: dateOf(item),
      label: item.title,
      sub: whenOf(item),
      open: item.open,
      spoken: joinParts(kind ? `${kind}: ${item.title}` : item.title, item.when),
    });
  const none = (key: string, label: string, value: string, sub?: string, open?: () => void) =>
    items.push({
      key,
      tone: "muted",
      value,
      label,
      ...(sub ? { sub } : {}),
      ...(open ? { open } : {}),
      spoken: joinParts(`${label}: ${value}`, sub),
    });
  if (test) add("test", "bad", null, test);
  if (deadline) add("deadline", "warn", "Nächste Frist", deadline);
  else if (!missing.includes("Fristen")) none("deadline", "Nächste Frist", noDeadline.value, noDeadline.sub);
  if (exam) add("exam", "bad", "Nächste Prüfung", exam);
  else if (noExam && !missing.includes("Prüfungen"))
    none("exam", "Nächste Prüfung", noExam.value, undefined, noExam.open);
  if (missing.length)
    none("missing", `${missing.slice(0, -1).join(", ")} und ${missing[missing.length - 1] ?? ""}`, NOT_LOADED);
  return items;
}

/** What there is to learn and what is new, in numbers. */
export function counted(day: Day): Loose[] {
  const { cards, learn, documents, changes } = day;
  const items: Loose[] = [];
  if (cards.count)
    items.push({
      key: "cards",
      tone: "text",
      value: String(cards.count),
      label: cards.count === 1 ? "Karte fällig" : "Karten fällig",
      open: cards.open,
      spoken: `${count(cards.count, "Karte", "Karten")} fällig`,
    });
  if (learn && !notLoaded(day).includes("Lernplan")) items.push(learning(learn));
  if (documents)
    items.push({
      key: "documents",
      tone: "text",
      value: String(documents.count),
      label: "neu in ILIAS",
      open: documents.open,
      spoken: count(documents.count, "neue Unterlage", "neue Unterlagen"),
    });
  if (changes) {
    const all = changes.ilias === changes.count;
    items.push({
      key: "changes",
      tone: "text",
      value: String(changes.count),
      label: all ? "in ILIAS geändert" : changes.count === 1 ? "Änderung" : "Änderungen",
      ...(changes.ilias && !all ? { sub: `${changes.ilias} in ILIAS` } : {}),
      open: changes.open,
      spoken: changes.spoken,
    });
  }
  return items;
}

function learning({ open, spent, value, sub, go }: NonNullable<Day["learn"]>): Loose {
  const base = { key: "learn", tone: "text" as const, open: go, spoken: joinParts(`Heute lernen: ${value}`, sub) };
  const done = spent > 0 ? { sub: `${minutes(spent)} abgehakt` } : {};
  if (open >= 60)
    return {
      ...base,
      value: hours(open),
      unit: "Std.",
      label: "heute lernen",
      ...done,
    };
  if (open > 0) return { ...base, value: String(open), unit: "Min.", label: "heute lernen", ...done };
  if (spent > 0) return { ...base, value: "fertig", label: "Lernplan heute", ...done };
  // `value` names the cards here where some are due; they have their own place.
  return /^\d/.test(value) || value === "nichts eingeplant"
    ? { ...base, tone: "muted", value: "nichts", label: "eingeplant" }
    : { ...base, tone: "muted", value, label: "Lernplan" };
}
