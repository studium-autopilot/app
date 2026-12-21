/**
 * The demo's Studierendenwerk: invented meal plans in the shape of the real feed (`/wp-json/mealplans/v1/canteens/<feed>`), for
 * this week and the next, weekdays only, relative to the clock. Mensa Prinz Karl answers `[]`, as the closed canteen does. The web
 * harness's `saMensa` (`MensaScenario`) makes every canteen answer 503, a maintenance page, or a plan with two unreadable entries.
 */
import { addDays, mondayOf, type IsoDate } from "@studium-autopilot/core";
import { type DemoReply, type DemoRequest, type DemoServer } from "./http";
import type { DemoDay } from "./dates";
import type { MensaScenario } from "./scenario";

interface DemoMeal {
  line: string;
  menu: string[];
  icons?: string[];
  allergens?: string[];
  price: string;
}

/** A week of meals, one list per weekday: counters, prices and marks vary as on a real plan. */
const MAINS: readonly DemoMeal[][] = [
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Linsen-Dal mit Basmatireis [vegan]", "Gurkensalat"],
      icons: ["vegan"],
      allergens: ["Sn", "Se"],
      price: "3,70",
    },
    {
      line: "Tagesmenü",
      menu: ["Hähnchengeschnetzeltes [G]", "Champignonrahm", "Reis"],
      icons: ["G"],
      allergens: ["ML", "Se"],
      price: "4,10",
    },
    {
      line: "Pasta",
      menu: ["Penne mit Bolognese [R] oder Tomatensoße [V]", "Reibekäse"],
      icons: ["R", "V"],
      allergens: ["Gl-a", "ML", "Se"],
      price: "3,20",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Kichererbsen-Curry [vegan]", "Couscous"],
      icons: ["vegan"],
      allergens: ["Gl-a", "So"],
      price: "3,70",
    },
    {
      line: "Tagesmenü vegetarisch",
      menu: ["Gemüselasagne", "Tomatensalat"],
      icons: ["V"],
      allergens: ["ML", "Gl-a", "Ei"],
      price: "3,90",
    },
    {
      line: "Tagesmenü",
      menu: ["Rindergulasch [R]", "Bandnudeln", "Rotkraut"],
      icons: ["R"],
      allergens: ["Gl-a", "Ei", "Se", "ALK"],
      price: "4,30",
    },
    {
      line: "Aktionsessen",
      menu: ["Ofenkartoffel mit Kräuterquark [V]", "Krautsalat"],
      icons: ["V"],
      allergens: ["ML"],
      price: "4,60",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Gemüse-Paella [vegan]", "Rucolasalat"],
      icons: ["vegan"],
      allergens: ["Sf"],
      price: "3,70",
    },
    {
      line: "Tagesmenü",
      menu: ["Seelachsfilet [F]", "Kräutersoße", "Petersilienkartoffeln"],
      icons: ["F"],
      allergens: ["Fi", "ML", "Gl-a"],
      price: "4,50",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Tofu-Gemüse-Pfanne [vegan]", "Mie-Nudeln"],
      icons: ["vegan"],
      allergens: ["So", "Gl-a", "Sa"],
      price: "3,70",
    },
    {
      line: "Tagesmenü vegetarisch",
      menu: ["Spinat-Ricotta-Cannelloni", "Feldsalat"],
      icons: ["V"],
      allergens: ["ML", "Gl-a"],
      price: "3,90",
    },
    {
      line: "Schwäbisches Gericht",
      menu: ["Maultaschen mit Zwiebelschmelze [S/R]", "Kartoffelsalat"],
      icons: ["S", "R"],
      allergens: ["Gl-a", "Ei", "Sn"],
      price: "4,10",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Chili sin Carne [vegan]", "Tortilla-Chips"],
      icons: ["vegan"],
      allergens: ["Gl-a"],
      price: "3,70",
    },
    {
      line: "Tagesmenü vegetarisch",
      menu: ["Kaiserschmarrn", "Apfelkompott"],
      icons: ["V"],
      allergens: ["Ei", "ML", "Gl-a"],
      price: "3,50",
    },
    {
      line: "Tagesmenü",
      menu: ["Currywurst [S]", "Pommes frites"],
      icons: ["S"],
      allergens: ["Sn", "Se"],
      price: "3,90",
    },
  ],
];

const SALAD: DemoMeal = {
  line: "Salat-/ Gemüsebuffet 100g",
  menu: ["Salat- und Gemüsebuffet"],
  allergens: ["Se", "Sn"],
  price: "1,20",
};
const SIDES_ON: readonly DemoMeal[] = [{ line: "Beilagen SB", menu: ["Beilagenbuffet"], price: "1,35" }];
const DESSERTS: readonly DemoMeal[] = [
  { line: "Dessert vorport.", menu: ["Schokoladenpudding mit Vanillesoße"], allergens: ["ML"], price: "1,15" },
  { line: "Dessert vorport.", menu: ["Obstsalat"], price: "1,30" },
  { line: "Dessert vorport.", menu: ["Apfelstrudel"], allergens: ["Gl-a", "ML", "Ei"], price: "1,60" },
  { line: "Dessert vorport.", menu: ["Joghurt mit Beeren"], allergens: ["ML"], price: "1,15" },
  { line: "Dessert vorport.", menu: ["Grießflammeri mit Kirschen"], allergens: ["ML", "Gl-a"], price: "1,25" },
];

/** The buffets and the dessert of weekday `day` (0 = Monday): the side buffet on some days only, another dessert each day. */
const sidesOf = (day: number): DemoMeal[] => [
  SALAD,
  ...(day % 2 === 0 ? SIDES_ON : []),
  DESSERTS[day % DESSERTS.length]!,
];

const CAFETERIA: readonly DemoMeal[] = [
  {
    line: "Angebot des Tages",
    menu: ["Flammkuchen mit Kürbis und Feta [V]"],
    icons: ["V"],
    allergens: ["ML", "Gl-a"],
    price: "5,60",
  },
  { line: "Angebot des Tages", menu: ["Pommes frites"], price: "1,95" },
];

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
          guestPrice: meal.price,
          pupilPrice: meal.price,
          menuDate: date,
          menu: meal.menu,
          meats: (meal.icons ?? []).filter((icon) => /^[FGKLRSW]$/.test(icon)),
          icons: meal.icons ?? [],
          filtersInclude: (meal.icons ?? []).filter((icon) => icon === "vegan" || icon === "V"),
          allergens: meal.allergens ?? [],
          additives: [],
          co2: null,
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
