import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const mobile = fileURLToPath(new URL("../../", import.meta.url));
const pages = join(mobile, "app", "(seiten)");

/** The screen module a page route re-exports ("../../src/screens/dates/ExamsScreen"). */
function screenSource(route: string): string {
  const file = readFileSync(join(pages, `${route}.tsx`), "utf8");
  const from = /from "([^"]+)"/.exec(file)?.[1];
  if (!from) throw new Error(`${route}: no re-export`);
  return readFileSync(join(pages, route, "..", `${from}.tsx`), "utf8");
}

/** Pages in the ≡ list: no back arrow, the history is back. */
const LIST_PAGES = ["termine/index", "pruefungen", "anmeldungen", "studium/index", "lernplan/index", "karteikarten/index", "mensa", "kontakte"];
/** Details pushed over a page: a chevron on the title's line. */
const DETAILS = ["termine/[id]", "unterlagen/[folderId]", "unterlagen/neu", "unterlagen/sitzungen", "unterlagen/weiteres", "unterlagen/eigene/[code]", "studium/[code]", "studium/info/[code]", "studium/musterplan", "studium/suche", "lernplan/[code]", "lernplan/wochen", "karteikarten/[deckId]"];

describe("pages without a native bar", () => {
  it("hides the bar for every page (Philip, 11.11.: the back arrow's row made the page space inefficient)", () => {
    expect(readFileSync(join(mobile, "src", "ui", "stackOptions.ts"), "utf8")).toMatch(/headerShown: false/);
    expect(readFileSync(join(pages, "_layout.tsx"), "utf8")).toMatch(/pageStackOptions\(colors\)/);
  });

  it("gives every page its head in the page, and none a bar title, bar actions or a bar search", () => {
    for (const route of [...LIST_PAGES, ...DETAILS]) {
      const source = screenSource(route);
      expect(source, route).toMatch(/head=\{\{/);
      expect(source, route).not.toMatch(/Stack\.Screen|Stack\.Toolbar|HeaderActions|headerSearchBarOptions/);
    }
  });

  it("covers the head while a sheet is up (on a phone it showed sliced above the sheet's edge, 11.11.)", () => {
    expect(readFileSync(join(pages, "_layout.tsx"), "utf8")).toMatch(/<StatusBand covered=\{!focused \|\| sheets > 0\} \/>/);
    expect(readFileSync(join(mobile, "src", "ui", "Sheet.tsx"), "utf8")).toMatch(/useSheetCover\(visible\)/);
  });

  it("lets ≡ float over the content on its own tinted glass and shadow, with no band behind it (Philip, 13.11.: \"Black bar at the bottom of all screens need to be removed\")", () => {
    const nav = readFileSync(join(mobile, "src", "screens", "shell", "NavControls.tsx"), "utf8");
    expect(nav).not.toMatch(/linear-gradient|ButtonBand/);
    expect(nav).toMatch(/glassEffect\(\{ glass: \{ variant: "regular", interactive: true, tint: glassTint\(theme\) \}/);
    expect(nav).toMatch(/\n {6}<ButtonShadow right=\{bar\.right\} bottom=\{bar\.bottom\} \/>\n {6}<Host /);
  });

  it("keeps the search page's head and field out of the scroll view (review o3: focused, the field slid under the status band)", () => {
    const search = screenSource("studium/suche");
    expect(search).toMatch(/<Screen\s[^>]*\bpinned\b/);
    expect(search).toMatch(/below: <SearchField [^>]*autoFocus/);
    // The pinned head is drawn above the scroll view, which holds only the results.
    const screen = readFileSync(join(mobile, "src", "ui", "Screen.tsx"), "utf8");
    expect(screen).toMatch(/\{head && !fixedHead \? \(/);
    expect(screen).toMatch(/<PageHead \{\.\.\.fixedHead\} \/>\s*<\/View>\s*<View style=\{styles\.fill\}>\s*\{page\}/);
  });

  it("lets the keyboard move a page only to lift its focused field (review o4: behind its status sheet the module page jumped up by the status bar's height, its title cut in half)", () => {
    // Every page with a text field hears the keyboard, whether the field is in its head or in its content.
    const fields: Record<string, string> = {
      index: "TodayAgenda",
      "studium/index": "OwnCourses",
      "studium/[code]": "ModuleDetail",
      "studium/suche": "SearchField",
      "termine/[id]": "TextField",
    };
    for (const [route, field] of Object.entries(fields)) {
      const source = screenSource(route);
      expect(source, route).toMatch(new RegExp(`<${field}\\b`));
      expect(source, route).toMatch(/<Screen\s[^>]*\bkeyboard\b/);
    }
    // React Native keeps a keyboard-aware page no higher than `-contentInset.top` whenever a keyboard comes or goes: a keyboard
    // page under the status bar holds the bar's height as that inset, so the floor is where it rests.
    const screen = readFileSync(join(mobile, "src", "ui", "Screen.tsx"), "utf8");
    expect(screen).toMatch(/const underBar = Boolean\(keyboard\) && !fixedHead && !header;\s+const bar = useUnderBar\(underBar, insets\.top\);/);
    expect(screen).toMatch(/\{ contentInsetAdjustmentBehavior: "never" as const, contentOffset: start,/);
    // The inset is set with the page's own bottom one, which takes back the room a keyboard left (`staleKeyboardRoom`).
    expect(screen).toMatch(/contentInset=\{\{ top: underBar \? insets\.top : 0, bottom: room\.bottom \}\}/);
    expect(screen).toMatch(/const \[start\] = useState\(\{ x: 0, y: -insetTop \}\);/);
    expect(screen).toMatch(/\{\.\.\.bar\.props\}/);
    expect(screen).toMatch(/paddingBottom: pageEnd\(insets\.bottom, edge, endInside\) \+ end/);
  });

  it("keeps the event page's head out of the scroll view too, with a page's title (review o4: focused, \"Meine Notiz\" took the chevron and the title under the band; the title was smaller than the day under it)", () => {
    const event = screenSource("termine/[id]");
    expect(event).toMatch(/<Screen\s+keyboard\s+pinned\s/);
    expect(readFileSync(join(mobile, "src", "ui", "PageHead.tsx"), "utf8")).toMatch(/<Txt variant="title" selectable=\{selectable\}>/);
  });

  it("puts the chevron back on detail pages only", () => {
    for (const route of DETAILS) expect(screenSource(route), route).toMatch(/back: true/);
    for (const route of LIST_PAGES) expect(screenSource(route), route).not.toMatch(/back: true/);
  });
});
