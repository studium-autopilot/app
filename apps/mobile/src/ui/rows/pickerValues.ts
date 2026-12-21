/**
 * The values Android's Material 3 date and time picker dialogs take and give (`DateTimeRow.android.tsx`). Only wall-clock parts
 * cross this edge, so no instant is ever compared with "today" and a change of summer time doesn't shift a day or a minute.
 * Its own file, without React, so it is tested in Node.
 */
import { fromDayNumber, toDayNumber, type IsoDate } from "@studium-autopilot/core";

const MS_PER_DAY = 86_400_000;

/** Material's date picker counts in UTC days: a day is that day's UTC midnight, whatever zone the phone is in. */
export function pickerDay(day: IsoDate): string {
  return new Date(toDayNumber(day) * MS_PER_DAY).toISOString();
}

/** The UTC day the date picker reports, as the day the student tapped. */
export function pickedDay(picked: Date): IsoDate {
  return fromDayNumber(Math.floor(picked.getTime() / MS_PER_DAY));
}

/**
 * The time picker reads the hour and minute of an instant in the phone's zone and reports them on that instant's day. A fixed day
 * in mid-January carries them: no zone changes its clock then, so every minute of the day exists on it, 02:30 too, which the
 * night summer time starts skips.
 */
export function pickerTime(minute: number): string {
  return new Date(2027, 0, 15, Math.floor(minute / 60), minute % 60).toISOString();
}

/** The hour and minute the time picker reports, in minutes after midnight. */
export function pickedMinute(picked: Date): number {
  return picked.getHours() * 60 + picked.getMinutes();
}
