/** The demo's overview of opening hours ("/oeffnungszeiten/"), in the markup of the Studierendenwerk's. */
import type { IsoDate } from "@studium-autopilot/core";

const HOURS: Readonly<Record<string, readonly (readonly [title: string, ...lines: (readonly [string, string])[]])[]>> =
  {
    mensen: [
      [
        "Mensa Wilhelmstraße",
        ["Mo - Do", "08:00 Uhr - 17.00 Uhr (Cafeteria)"],
        ["Fr", "08:00 Uhr - 16:00 Uhr (Cafeteria)"],
        ["Essensausgabe", "11:15 Uhr - 14:00 Uhr"],
      ],
      ["Morgenstelle", ["Mo - Fr", "11:30 Uhr - 14:00 Uhr"]],
      ["Prinz Karl", ["Aktuell", "geschlossen"]],
    ],
    cafeterien: [
      [
        "Cafeteria Wilhelmstraße",
        ["Warmes Mittagessen", "bis 16:00 Uhr"],
        ["Mo - Do", "8.00 Uhr - 18.00 Uhr, Kaffeebar von 10.00 bis 18.00 Uhr geöffnet"],
        ["Fr", "8.00 Uhr - 17.00 Uhr, Kaffeebar von 10.00 bis 17.00 Uhr geöffnet"],
        ["Sa", "10:00 - 15:00 Uhr"],
      ],
      [
        "Cafeteria Morgenstelle",
        ["Mo - Do", "08:00 Uhr - 17:00 Uhr"],
        ["Fr", "08:00 Uhr - 16:00 Uhr"],
        ["Tagesessen", "11:00 Uhr - 14:30 Uhr"],
      ],
    ],
  };

/** "2026-12-23" → "23.12.26", as the overview writes a day. */
export const overviewDay = (date: IsoDate): string => `${date.slice(8)}.${date.slice(5, 7)}.${date.slice(2, 4)}`;

/** The overview's markup, as `readOpenings` reads it; `shut` adds the closure's line to every canteen that is open otherwise. */
export function hoursOverview(facility: string, shut: string | null): string | null {
  const blocks = HOURS[facility]?.map(([title, ...lines]) => {
    const closed = lines.some(([label]) => label === "Aktuell");
    const all = shut && !closed ? [...lines, [shut, "geschlossen"] as const] : lines;
    const rows = all.map(
      ([label, text]) => `<div class="opening_hours--time"><div>${label}</div><div>${text}</div></div>`,
    );
    return `<div class="opening_hours"><div class="opening_hours--content"><div class="title">${title}</div>${rows.join("")}</div></div>`;
  });
  return blocks ? `<html><body>${blocks.join("")}</body></html>` : null;
}
