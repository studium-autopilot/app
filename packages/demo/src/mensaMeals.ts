/** The invented meals of the demo's canteens, in the words, marks and codes of the real feed. */

export interface DemoMeal {
  line: string;
  menu: string[];
  icons?: string[];
  allergens?: string[];
  additives?: string[];
  co2?: number;
  price: string;
  /** For staff and guests; the students' where the canteen has one price. */
  guests?: string;
}

/** A week of meals, one list per weekday: counters, prices and marks vary as on a real plan. */
export const MAINS: readonly DemoMeal[][] = [
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Linsen-Dal mit Basmatireis [vegan]", "Gurkensalat"],
      icons: ["vegan"],
      allergens: ["Sn", "Se"],
      additives: ["4"],
      co2: 310,
      price: "3,70",
      guests: "8,35",
    },
    {
      line: "Tagesmenü",
      menu: ["Hähnchengeschnetzeltes [G]", "Champignonrahm", "Reis"],
      icons: ["G"],
      allergens: ["ML", "Se"],
      price: "4,10",
      guests: "8,75",
    },
    {
      line: "Pasta",
      menu: ["Penne mit Bolognese [R] oder Tomatensoße [V]", "Reibekäse"],
      icons: ["R", "V"],
      allergens: ["Gl-a", "ML", "Se"],
      price: "3,20",
      guests: "7,40",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Kichererbsen-Curry [vegan]", "Couscous"],
      icons: ["vegan"],
      allergens: ["Gl-a", "So"],
      price: "3,70",
      guests: "8,35",
    },
    {
      line: "Tagesmenü vegetarisch",
      menu: ["Gemüselasagne", "Tomatensalat"],
      icons: ["V", "top"],
      allergens: ["ML", "Gl-a", "Gl-e", "Ei"],
      price: "3,90",
      guests: "8,55",
    },
    {
      line: "Tagesmenü",
      menu: ["Rindergulasch [R]", "Bandnudeln", "Rotkraut"],
      icons: ["R"],
      allergens: ["Gl-a", "Ei", "Se", "ALK"],
      price: "4,30",
      guests: "9,00",
    },
    {
      line: "Aktionsessen",
      menu: ["Ofenkartoffel mit Kräuterquark [V]", "Krautsalat"],
      icons: ["V"],
      allergens: ["ML"],
      price: "-",
      guests: "-",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Gemüse-Paella [vegan]", "Rucolasalat"],
      icons: ["vegan"],
      allergens: ["Sf"],
      price: "3,70",
      guests: "8,35",
    },
    {
      line: "Tagesmenü",
      menu: ["Seelachsfilet [F]", "Kräutersoße", "Petersilienkartoffeln"],
      icons: ["F"],
      allergens: ["Fi", "ML", "Gl-a"],
      price: "4,50",
      guests: "9,20",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: [
        "Bunte Tofu-Gemüse-Pfanne mit Paprika und Mandelstiften, dazu Mie-Nudeln und Limettendip [vegan]",
        "Salat der Saison",
      ],
      icons: ["vegan"],
      allergens: ["So", "Gl-a", "Gl-d", "Sa", "Nu-a"],
      price: "3,70",
      guests: "8,35",
    },
    {
      line: "Tagesmenü vegetarisch",
      menu: ["Spinat-Ricotta-Cannelloni", "Feldsalat"],
      icons: ["V"],
      allergens: ["ML", "Gl-a"],
      price: "3,90",
      guests: "8,55",
    },
    {
      line: "Schwäbisches Gericht",
      menu: ["Maultaschen mit Zwiebelschmelze [S/R]", "Kartoffelsalat"],
      icons: ["S", "R"],
      allergens: ["Gl-a", "Ei", "Sn"],
      price: "4,10",
      guests: "8,75",
    },
  ],
  [
    {
      line: "Tagesmenü vegan",
      menu: ["Chili sin Carne [vegan]", "Tortilla-Chips"],
      icons: ["vegan"],
      allergens: ["Gl-a"],
      price: "3,70",
      guests: "8,35",
    },
    {
      line: "Tagesmenü vegetarisch",
      menu: ["Kaiserschmarrn", "Apfelkompott"],
      icons: ["V"],
      allergens: ["Ei", "ML", "Gl-a"],
      price: "3,50",
      guests: "7,90",
    },
    {
      line: "Tagesmenü",
      menu: ["Currywurst [S]", "Pommes frites"],
      icons: ["S"],
      allergens: ["Sn", "Se"],
      additives: ["2", "3", "11"],
      price: "3,90",
      guests: "8,55",
    },
  ],
];

const SALAD: DemoMeal = {
  line: "Salat-/ Gemüsebuffet 100g",
  menu: ["Salat- und Gemüsebuffet"],
  allergens: ["Se", "Sn"],
  additives: ["1", "9"],
  price: "1,20",
  guests: "2,00",
};
const SIDES_ON: readonly DemoMeal[] = [
  { line: "Beilagen SB", menu: ["Beilagenbuffet"], price: "1,35", guests: "1,95" },
];
const DESSERTS: readonly DemoMeal[] = [
  {
    line: "Dessert vorport.",
    menu: ["Schokoladenpudding mit Vanillesoße"],
    allergens: ["ML"],
    price: "1,15",
    guests: "1,75",
  },
  { line: "Dessert vorport.", menu: ["Obstsalat [vegan]"], icons: ["vegan"], price: "1,30", guests: "1,90" },
  { line: "Dessert vorport.", menu: ["Apfelstrudel"], allergens: ["Gl-a", "ML", "Ei"], price: "1,60", guests: "2,20" },
  { line: "Dessert vorport.", menu: ["Joghurt mit Beeren"], allergens: ["ML"], price: "1,15", guests: "1,75" },
  {
    line: "Dessert vorport.",
    menu: ["Grießflammeri mit Kirschen"],
    allergens: ["ML", "Gl-a"],
    price: "1,25",
    guests: "1,85",
  },
];

/** The buffets and the dessert of weekday `day` (0 = Monday): the side buffet on some days only, another dessert each day. */
export const sidesOf = (day: number): DemoMeal[] => [
  SALAD,
  ...(day % 2 === 0 ? SIDES_ON : []),
  DESSERTS[day % DESSERTS.length]!,
];

export const CAFETERIA: readonly DemoMeal[] = [
  {
    line: "Angebot des Tages",
    menu: ["Flammkuchen mit Kürbis und Feta [V]"],
    icons: ["V"],
    allergens: ["ML", "Gl-a"],
    price: "5,60",
  },
  { line: "Angebot des Tages", menu: ["Pommes frites"], price: "1,95" },
];
