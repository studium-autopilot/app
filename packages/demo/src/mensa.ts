/**
 * The demo's Studierendenwerk: invented meal plans in the shape of the real feed (`/wp-json/mealplans/v1/canteens/<feed>`), for
 * this week and the next, weekdays only, relative to the clock. Mensa Prinz Karl answers `[]`, as the closed canteen does. The web
 * harness's `saMensa` (`MensaScenario`) makes every canteen answer 503, a maintenance page, or a plan with two unreadable entries,
 * or closes them for some days on the overview of opening hours, which is served here too.
 */
import { addDays, mondayOf, type IsoDate } from "@studium-autopilot/core";
import { type DemoReply, type DemoRequest, type DemoServer } from "./http";
import type { DemoDay } from "./dates";
import { CAFETERIA, MAINS, sidesOf } from "./mensaMeals";
import { hoursOverview, overviewDay } from "./mensaHours";
import type { MensaScenario } from "./scenario";

const FEEDS: Readonly<Record<string, "mensa" | "cafeteria" | "closed">> = {
  "621": "mensa",
  "611": "mensa",
  "724": "cafeteria",
  "715": "cafeteria",
  "623": "closed",
};

const json = (body: unknown): DemoReply => ({
  status: 200,
  headers: { "content-type": "application/json; charset=UTF-8" },
  body: JSON.stringify(body),
});

function menus(kind: "mensa" | "cafeteria", monday: IsoDate, feed: string) {
  const out: Record<string, unknown>[] = [];
  for (let week = 0; week < 2; week++) {
    for (let day = 0; day < 5; day++) {
      const date = addDays(monday, week * 7 + day);
      // The second Mensa shows the week shifted by a day, so switching canteens shows another plan.
      const mains = MAINS[(day + week + (feed === "611" ? 1 : 0)) % MAINS.length] ?? [];
      for (const meal of kind === "mensa" ? [...mains, ...sidesOf((day + week) % 5)] : CAFETERIA) {
        out.push({
          id: String(out.length + 1),
          menuLine: meal.line,
          studentPrice: meal.price,
          guestPrice: meal.guests ?? meal.price,
          pupilPrice: meal.guests ?? meal.price,
          menuDate: date,
          menu: meal.menu,
          meats: (meal.icons ?? []).filter((icon) => /^[FGKLRSW]$/.test(icon)),
          icons: meal.icons ?? [],
          filtersInclude: (meal.icons ?? []).filter((icon) => icon === "vegan" || icon === "V"),
          allergens: meal.allergens ?? [],
          additives: meal.additives ?? [],
          co2: meal.co2 ?? null,
        });
      }
    }
  }
  return out;
}

/** The entries `partial` breaks: the third and the sixth lose their date, which the reader needs. */
const BROKEN_ENTRIES: ReadonlySet<number> = new Set([2, 5]);

const withBrokenEntries = (entries: Record<string, unknown>[]) =>
  entries.map((entry, index) => (BROKEN_ENTRIES.has(index) ? { ...entry, menuDate: "" } : entry));

export function createMensaServer({ day, scenario }: { day: () => DemoDay; scenario?: MensaScenario }): DemoServer {
  return (request: DemoRequest) => {
    if (request.parsed.path === "/oeffnungszeiten/" && scenario !== "down" && scenario !== "broken") {
      const { today } = day();
      const shut =
        scenario === "break" ? `${overviewDay(addDays(today, -2))}.-${overviewDay(addDays(today, 2))}` : null;
      const body = hoursOverview(/[?&]facility=([a-z]+)/.exec(request.url)?.[1] ?? "", shut);
      if (body) return { status: 200, headers: { "content-type": "text/html; charset=UTF-8" }, body };
    }
    const feed = /^\/wp-json\/mealplans\/v1\/canteens\/(\d+)$/.exec(request.parsed.path)?.[1];
    const kind = feed ? FEEDS[feed] : undefined;
    if (!feed || !kind)
      return { status: 404, headers: { "content-type": "application/json" }, body: '{"code":"rest_no_route"}' };
    if (scenario === "down")
      return {
        status: 503,
        headers: { "content-type": "text/html; charset=UTF-8" },
        body: "<html><body>Service Unavailable</body></html>",
      };
    if (scenario === "broken")
      return {
        status: 200,
        headers: { "content-type": "text/html; charset=UTF-8" },
        body: "<html><body>Wartungsarbeiten</body></html>",
      };
    if (kind === "closed") return json([]);
    const entries = menus(kind, mondayOf(day().today), feed);
    return json({
      [feed]: {
        canteenId: feed,
        canteen: "Demo",
        menus: scenario === "partial" ? withBrokenEntries(entries) : entries,
      },
    });
  };
}
