/**
 * The colours of Heute's river (`screens/today/river`): the sky by the sun's height, the plane trees by the month, and the
 * paints of Tübingen's Neckarfront. A picture has its own colours in both colour sets; what stands beside it takes the theme's.
 */

/** The sky and the water at one height of the sun. */
export interface SkyFrame {
  /** Degrees above the horizon. */
  altitude: number;
  top: string;
  low: string;
  /** What everything in the picture darkens towards, and how far. */
  shade: string;
  dim: number;
  waterTop: string;
  waterLow: string;
  orb: string;
  /** Share of the windows with a light in them. */
  windows: number;
}

const NIGHT: SkyFrame = {
  altitude: -12,
  top: "#0c1529",
  low: "#2d4567",
  shade: "#0d182c",
  dim: 0.5,
  waterTop: "#22385a",
  waterLow: "#0b1526",
  orb: "#f3ecd2",
  windows: 0.6,
};
const DAY: SkyFrame = {
  altitude: 15,
  top: "#8fc6e2",
  low: "#e3f1ee",
  shade: "#5d7488",
  dim: 0,
  waterTop: "#8fc0c9",
  waterLow: "#2f6d79",
  orb: "#fffbe9",
  windows: 0,
};

/** Lowest sun first; the light between two frames is their mixture. */
export const MORNING_SKY: readonly SkyFrame[] = [
  NIGHT,
  {
    altitude: -4,
    top: "#4b5f8c",
    low: "#e6b8a6",
    shade: "#3b4560",
    dim: 0.26,
    waterTop: "#a99fae",
    waterLow: "#39466b",
    orb: "#ffe3bd",
    windows: 0.35,
  },
  {
    altitude: 4,
    top: "#a9cbdc",
    low: "#fbe3c4",
    shade: "#6f7f94",
    dim: 0.08,
    waterTop: "#a9c9cf",
    waterLow: "#447784",
    orb: "#fff0cd",
    windows: 0.1,
  },
  DAY,
];
export const EVENING_SKY: readonly SkyFrame[] = [
  NIGHT,
  {
    altitude: -5,
    top: "#262f59",
    low: "#b9758a",
    shade: "#33305a",
    dim: 0.36,
    waterTop: "#8c6a86",
    waterLow: "#232a50",
    orb: "#ffd9a0",
    windows: 0.62,
  },
  {
    altitude: 0,
    top: "#39426f",
    low: "#f2a981",
    shade: "#4b3a5c",
    dim: 0.26,
    waterTop: "#c98f86",
    waterLow: "#353c63",
    orb: "#ffd9a0",
    windows: 0.5,
  },
  {
    altitude: 7,
    top: "#86b4cf",
    low: "#fbdcae",
    shade: "#6b6a78",
    dim: 0.08,
    waterTop: "#b9c4ba",
    waterLow: "#44737c",
    orb: "#ffeab8",
    windows: 0.08,
  },
  DAY,
];

export interface TreePaint {
  dark: string;
  lit: string;
  /** 0 bare, 1 in full leaf. */
  leaf: number;
  /** 0 none, 1 thick on every twig. */
  snow: number;
}

/** A plane tree in each month, January first. */
export const TREE_YEAR: readonly TreePaint[] = [
  { dark: "#8b7a70", lit: "#a39287", leaf: 0, snow: 1 },
  { dark: "#87766b", lit: "#9f8e82", leaf: 0, snow: 0.55 },
  { dark: "#95a05f", lit: "#b9c77d", leaf: 0.25, snow: 0 },
  { dark: "#86b552", lit: "#b2d877", leaf: 0.85, snow: 0 },
  { dark: "#5f9f4b", lit: "#92c769", leaf: 1, snow: 0 },
  { dark: "#46894a", lit: "#78b765", leaf: 1, snow: 0 },
  { dark: "#3b7a45", lit: "#6aa95f", leaf: 1, snow: 0 },
  { dark: "#4c8046", lit: "#82ad5e", leaf: 1, snow: 0 },
  { dark: "#97923b", lit: "#c9c05e", leaf: 1, snow: 0 },
  { dark: "#cf842a", lit: "#f1b955", leaf: 1, snow: 0 },
  { dark: "#ab5829", lit: "#d98d4c", leaf: 0.6, snow: 0 },
  { dark: "#8b7a70", lit: "#a39287", leaf: 0, snow: 0.85 },
];

export const RIVER = {
  walls: ["#e9c98c", "#e3a58a", "#f0e2c4", "#a9b9bf", "#dfb36f", "#eccdb8", "#c9cfae", "#e6b79c"],
  roofs: ["#8d4b3c", "#7b4438", "#9a5a44", "#6f4a42"],
  timber: "#7a5140",
  shutters: ["#5f7d6a", "#7d5a4a", "#5b7288"],
  hill: "#7c9a78",
  farHill: "#8aa596",
  vineyard: "#5f8060",
  castle: "#d9c9a8",
  castleRoof: "#8b5a4c",
  church: "#d8c6a2",
  churchRoof: "#8d5546",
  spire: "#5f7a74",
  clock: "#fbf5e3",
  tower: "#f0c65a",
  towerRoof: "#6d463c",
  quay: "#b9a88e",
  quayEdge: "#efe6d4",
  gardenWall: "#c3b59b",
  nearBark: "#5d4d44",
  barkLight: "#cfc3ae",
  stone: "#c7a983",
  stoneLight: "#e4cda9",
  stoneDark: "#9c8160",
  iron: "#4a4240",
  ironNight: "#d8cbb8",
  glow: "#ffd88a",
  lamp: "#fff2cf",
  ember: "#ffb74f",
  garland: ["#ffc861", "#fff1c2", "#ff9d6b", "#ffe08a"],
  flowers: ["#e4577a", "#f0889a", "#d8405f"],
  snow: "#ffffff",
  shadow: "#0b1d2a",
  deadline: "#e09a2b",
  exam: "#b8433a",
  flagEdge: "#fffaf0",
  hull: "#6d4128",
  hullLight: "#a76d43",
  plank: "#c08a5a",
  pole: "#c99b5f",
  shirt: "#f7f2e6",
  trousers: "#39495c",
  straw: "#ecd9a4",
  hatBand: "#2f4a6b",
  skin: ["#e3b18d", "#ecc3a0", "#c98f6b"],
  coats: ["#c65f45", "#3f7f86", "#d3a23f", "#7a5c86"],
  blanket: "#a8413c",
  swan: "#fbfaf5",
  cloud: "#ffffff",
  inkDark: "#0c1c29",
  inkLight: "#fff6ea",
} as const;

/** The Neckarfront's own paints: its plaster, its shutters, its tiles and the slate of the Hölderlinturm. */
export const FRONT = {
  walls: {
    tower: "#f3c95a",
    towerHouse: "#eed594",
    paleGreen: "#dbe3c8",
    grey: "#d3ccba",
    white: "#f5f0e3",
    cream: "#f2e3b0",
    orange: "#e09a45",
    brown: "#cfa05a",
    pink: "#e8bfae",
    yellow: "#f0bf45",
    mint: "#aed3c4",
  },
  shutters: {
    green: "#3f7055",
    brown: "#6b4636",
    red: "#a8403c",
    slate: "#6d7480",
    forest: "#335a52",
    leaf: "#6f9a5c",
    blue: "#7c93ab",
    teal: "#2f7f83",
  },
  roofs: { red: "#a9573f", brown: "#83493a", dark: "#5f4640" },
  slate: "#566273",
  stone: "#bfae92",
  frame: "#fbf7ec",
  pane: "#56616b",
  hedge: "#5f8a4f",
  willow: "#8fae55",
  willowLit: "#bccf7c",
  willowBare: "#b0904f",
  castleWall: "#ead9b2",
  castleStone: "#c9b894",
  castleRoof: "#b55a3e",
  backrest: "#d98a3d",
} as const;
