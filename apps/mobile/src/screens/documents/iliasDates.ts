import { daysBetween, isIsoDate, type IsoDate } from "@studium-autopilot/core";
import { shortDate } from "../../ui/format";
import { endsSoon } from "../../ui/labels";

const MONTHS = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
/** "2. Dez 2026", "13. Okt. 2026", also with "Mrz" for March. */
const ILIAS_DATE = /\b(\d{1,2})\.\s?(Jan|Feb|Mär|Mrz|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)\.?\s(\d{4})\b/gi;

/**
 * A date as ILIAS writes it in an object's properties ("Abgabetermin: 2. Dez 2026, 12:00") the app's way ("Abgabetermin: Mi
 * 02.12., 12:00"), the year only outside the current study year (`shortDate`): beside "Mi 02.12." in "Als Nächstes" it read as
 * another date, and it broke a row's meta line in two (module page declutter, round 2). The time after it stays; anything that
 * isn't a real date stays as written, and so do ILIAS's "Heute" and "Gestern".
 */
export function iliasDates(text: string, today: IsoDate): string {
  return text.replace(ILIAS_DATE, (whole, day: string, name: string, year: string) => {
    const date = isoOf(day, name, year);
    return date ? shortDate(date, today) : whole;
  });
}

/** ILIAS's words for today and tomorrow in place of a date ("Abgabetermin: Heute, 12:00"); "Gestern" is past. */
const SOON_WORD = /^Abgabetermin:?\s*(Heute|Morgen)\b/i;

/**
 * Whether an object's properties name a submission deadline ("Abgabetermin: 2. Dez 2026, 12:00", "Abgabetermin: Morgen, 12:00")
 * from today to a week ahead: its row's line is amber then, as the same deadline is in Termine and on Heute.
 */
export function dueSoon(properties: readonly string[], today: IsoDate): boolean {
  return properties.some(
    (property) =>
      /^Abgabetermin\b/i.test(property) &&
      (SOON_WORD.test(property) ||
        [...property.matchAll(ILIAS_DATE)].some(([, day = "", name = "", year = ""]) => {
          const date = isoOf(day, name, year);
          return date !== null && daysBetween(today, date) >= 0 && endsSoon(date, today);
        })),
  );
}

function isoOf(day: string, name: string, year: string): IsoDate | null {
  const month = name.toLowerCase() === "mrz" ? 3 : MONTHS.indexOf(name.toLowerCase()) + 1;
  const date = `${year}-${String(month).padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isIsoDate(date) ? date : null;
}
