import type { SFSymbol } from "expo-symbols";

/**
 * How many link tiles go in a row: at most `max`, the most that leaves no cell empty, else the one that leaves the fewest, never
 * fewer than half of `max` (or two). Several groups (`counts`) share one number, so their grids line up.
 */
export function tileColumns(counts: number | readonly number[], max: number): number {
  const groups = typeof counts === "number" ? [counts] : counts;
  const largest = Math.max(0, ...groups);
  if (largest <= max) return Math.max(1, largest);
  const empty = (columns: number) => groups.reduce((sum, count) => sum + ((columns - (count % columns)) % columns), 0);
  let best = max;
  const fewest = Math.min(max, Math.max(2, Math.ceil(max / 2)));
  for (let columns = max; columns >= fewest; columns--) {
    if (empty(columns) === 0) return columns;
    if (empty(columns) < empty(best)) best = columns;
  }
  return best;
}

/**
 * Width of a word in points at `size` in the system font's 600 weight, from its letters' classes (narrow, wide, capitals, the
 * rest); within a few points of SF Pro ("Fremdsprachenzentrum" 173 pt at 15 pt), never far under.
 */
export function wordWidth(word: string, size: number): number {
  let em = 0;
  for (const c of word)
    em += /[iljI.,:;'!|]/.test(c)
      ? 0.28
      : /[tfr-]/.test(c)
        ? 0.4
        : /[mw]/.test(c)
          ? 0.9
          : /[MW]/.test(c)
            ? 1
            : /[A-ZÄÖÜ]/.test(c)
              ? 0.7
              : 0.6;
  return em * size;
}

/** What a tile spends beside its text: 10 pt of padding each side, the 28 pt symbol and 8 pt to the text, the hairlines. */
const TILE_FRAME = 2 * 10 + 28 + 8 + 2;

/**
 * The most tiles per row (up to `max`) whose text is wide enough for every word of every name (15 pt) and line (13 pt) at the
 * text scale: lines then break only between words, never inside one ("Universitätsbiblio-/thek" six to a row, review o2).
 */
export function tilesPerRow(
  texts: readonly { name: string; about: string }[],
  width: number,
  gap: number,
  scale: number,
  max: number,
): number {
  const words = (text: string, size: number) =>
    text
      .split(/\s+/)
      .filter(Boolean)
      .map((word) => wordWidth(word, size));
  const longest = Math.max(0, ...texts.flatMap((t) => [...words(t.name, 15), ...words(t.about, 13)])) * scale;
  for (let n = max; n > 1; n--) if ((width - (n - 1) * gap) / n - TILE_FRAME >= longest) return n;
  return 1;
}

/** What each link is, as a symbol on its tile; a link without its own goes by its kind (a page of the university). */
const SYMBOL: Readonly<Record<string, SFSymbol>> = {
  alma: "building.columns",
  ilias: "folder",
  postfach: "envelope",
  bibliothek: "books.vertical",
  fachbibliothek: "book",
  zdv: "printer",
  eduroam: "wifi",
  "campus-software": "laptopcomputer",
  studierendenwerk: "house",
  semesterticket: "tram",
  hochschulsport: "figure.run",
  fremdsprachenzentrum: "character.bubble",
  "studienbeginn-bachelor": "flag",
  "studienbeginn-master": "flag",
  studienbeginn: "flag",
  "faq-bachelor": "questionmark.circle",
  "faq-master": "questionmark.circle",
  "downloads-bachelor": "doc.text",
  "downloads-master": "doc.text",
  "pruefungsamt-fachbereich": "calendar",
  aktuelles: "newspaper",
  beeintraechtigung: "accessibility",
  veranstaltungen: "person.3",
  "career-service": "briefcase",
};

/** The portals used every day: they lead the phone's grid, larger and tinted. */
export const EVERYDAY_PORTALS: ReadonlySet<string> = new Set(["alma", "ilias", "postfach"]);

/** A phone tile has a third of the page and no line under its name: a name too long for it, or that says too little alone. */
const TILE_NAME: Readonly<Record<string, string>> = {
  bibliothek: "Unibibliothek",
  zdv: "Drucken & IT (ZDV)",
  fremdsprachenzentrum: "Sprachkurse",
};

export const tileName = (link: { id: string; name: string }): string => TILE_NAME[link.id] ?? link.name;

// Multi-segment suffixes precede single-segment ones so shorter suffixes (like "-lehramt") never shadow longer ones.
const SUFFIX_SYMBOLS: readonly (readonly [string, SFSymbol])[] = [
  ["-studienbeginn-lehramt", "flag"],
  ["-faq-bachelor", "questionmark.circle"],
  ["-faq-master", "questionmark.circle"],
  ["-faq-kogni", "questionmark.circle"],
  ["-faq-alma", "questionmark.circle"],
  ["-faq-dekanat", "questionmark.circle"],
  ["-faq-fachschaft", "questionmark.circle"],
  ["-faq-abschluss", "questionmark.circle"],
  ["-downloads-bachelor", "doc.text"],
  ["-downloads-master", "doc.text"],
  ["-downloads-lehramt", "doc.text"],
  ["-ordnungen-lehramt", "doc.text"],
  ["-pruefungsamt-lehramt", "calendar"],
  ["-pcb-bib", "book"],
  ["-bb-nawi", "book"],
  ["-studienbeginn", "flag"],
  ["-faq", "questionmark.circle"],
  ["-downloads", "doc.text"],
  ["-ordnungen", "doc.text"],
  ["-modulhandbuecher", "doc.text"],
  ["-studiengaenge", "doc.text"],
  ["-studium", "doc.text"],
  ["-bachelor", "doc.text"],
  ["-minor", "doc.text"],
  ["-master", "doc.text"],
  ["-lehramt", "doc.text"],
  ["-pruefungsamt", "calendar"],
  ["-pruefungstermine", "calendar"],
  ["-pruefungsanmeldung", "calendar"],
  ["-pruefungen", "calendar"],
  ["-klausuren", "calendar"],
  ["-fristen", "calendar"],
  ["-aktuelles", "newspaper"],
  ["-bibliothek", "book"],
  ["-urm", "laptopcomputer"],
  ["-beratung", "person.3"],
  ["-ausland", "person.3"],
  ["-fachschaft", "person.3"],
  ["-landespruefungsamt", "building.columns"],
  ["medizin-online", "doc.text"],
  ["-moses", "calendar"],
  ["-campus", "calendar"],
  ["-sprachkurse", "book"],
  ["-hochschule", "building.columns"],
  ["-klinikum", "briefcase"],
  ["-ilias", "folder"],
  ["-mail", "envelope"],
  ["-simed", "calendar"],
  ["-zamed", "calendar"],
  ["-pj", "briefcase"],
  ["-pj-portal", "briefcase"],
  ["-betriebsarzt", "doc.text"],
];

export function linkSymbol(id: string): SFSymbol {
  const exact = SYMBOL[id];
  if (exact) return exact;
  const suffix = SUFFIX_SYMBOLS.find(([end]) => id.endsWith(end));
  return suffix ? suffix[1] : "safari";
}
