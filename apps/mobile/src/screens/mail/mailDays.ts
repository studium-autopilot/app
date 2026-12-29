/** A list's mails under the days they came: near ones by day and week, older ones by month. */
import { addDays, mondayOf, parseIsoDate, toBerlin, type IsoDate } from "@studium-autopilot/core";
import type { MailSummary } from "@studium-autopilot/uni";
import { monthName, monthYear } from "../../ui/text";

export interface MailDays {
  label: string;
  mails: readonly MailSummary[];
}

function dayLabel(date: IsoDate, today: IsoDate): string {
  // A server's clock may run ahead: a mail "from tomorrow" came today.
  if (date >= today) return "Heute";
  if (date === addDays(today, -1)) return "Gestern";
  const monday = mondayOf(today);
  if (date >= monday) return "Diese Woche";
  if (date >= addDays(monday, -7)) return "Letzte Woche";
  const { year = 0, month = 1 } = parseIsoDate(date) ?? {};
  return date.slice(0, 4) === today.slice(0, 4) ? monthName(month) : monthYear(year, month);
}

/** The mails in their order, newest first, split where the label changes. */
export function byDays(mails: readonly MailSummary[], today: IsoDate): MailDays[] {
  const groups: { label: string; mails: MailSummary[] }[] = [];
  for (const mail of mails) {
    const label = dayLabel(toBerlin(mail.receivedAt).date, today);
    const last = groups.at(-1);
    if (last?.label === label) last.mails.push(mail);
    else groups.push({ label, mails: [mail] });
  }
  return groups;
}
