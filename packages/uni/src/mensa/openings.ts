/**
 * The Studierendenwerk's overview of opening hours (`Canteen.hoursSource.url`: the Mensen, or the Cafeterien): the only place that
 * says when a canteen closes for the holidays, which its meal plan doesn't know (over Christmas 2026 the feed listed a salad buffet
 * on days the Mensa was closed). A block per canteen, `.opening_hours`: its `.title`, then one `.opening_hours--time` per line
 * with a label and a text. The lines are kept as written; only closures are read into dates.
 */
import { cleanLine, isIsoDate, isoFromParts, truncate, type IsoDate } from "@studium-autopilot/core";
import { findAll, findFirst, hasClass, textOf } from "../html/query";
import { parseHtml } from "../html/tree";
import type { Session } from "../http/session";
import { CANTEENS } from "./canteens";
import { fetchFrom } from "./fetch";
import type { Canteen, CanteenId, CanteenOpening, OpeningLine, OpeningsRead, OpeningsResult } from "./types";

/** The page is about 140 KB. */
const OPENINGS_MAX_BYTES = 2 * 1024 * 1024;
const MAX_LINES = 20;
const TEXT_MAX = 200;

const CLOSED = /^geschlossen\b/i;
const DAY = String.raw`(\d{1,2})\.\s*(\d{1,2})\.?\s*(\d{4}|\d{2})?\.?`;
const RANGE = new RegExp(String.raw`^(?:vom\s+)?${DAY}\s*(?:-|–|bis)\s*(?:zum\s+)?${DAY}$`, "i");
const SINGLE = new RegExp(`^(?:am\\s+)?${DAY}$`, "i");

const fullYear = (year: string): number => (year.length === 2 ? 2000 + Number(year) : Number(year));

function dateOf(day: string, month: string, year: number): IsoDate | null {
  if (Number(month) < 1 || Number(month) > 12) return null;
  const date = isoFromParts(year, Number(month), Number(day));
  return isIsoDate(date) ? date : null;
}

/** "23.12.26.-06.01.27" → its two days; a start without a year takes the end's, or the one before ("23.12.-06.01.27"). */
function closureOf(label: string): { start: IsoDate; end: IsoDate } | null {
  const range = RANGE.exec(label);
  if (range) {
    const [, fromDay = "", fromMonth = "", fromYear, toDay = "", toMonth = "", toYear] = range;
    if (!toYear) return null;
    const endYear = fullYear(toYear);
    const startYear = fromYear ? fullYear(fromYear) : Number(fromMonth) > Number(toMonth) ? endYear - 1 : endYear;
    const start = dateOf(fromDay, fromMonth, startYear);
    const end = dateOf(toDay, toMonth, endYear);
    return start && end && start <= end ? { start, end } : null;
  }
  const [, day = "", month = "", year] = SINGLE.exec(label) ?? [];
  const date = year ? dateOf(day, month, fullYear(year)) : null;
  return date ? { start: date, end: date } : null;
}

function openingOf(lines: readonly OpeningLine[]): CanteenOpening {
  const shut = lines.filter((line) => CLOSED.test(line.text));
  return {
    lines,
    closures: shut.flatMap((line) => closureOf(line.label) ?? []),
    closed: shut.some((line) => /^(aktuell|derzeit|zurzeit|momentan)$/i.test(line.label)),
  };
}

/** The start tag of a block, however its class is written; quoted values are stepped over whole, as they may hold a "<" or ">". */
const BLOCK_TAG = /<[a-z](?:[^<>"']|"[^"]*"|'[^']*')*?\sclass\s*=\s*(?:["'](?:[^"'<>]*\s)?)?opening_hours(?=[\s"'>])/i;

/**
 * The page from its first block on. The four fifths before it (head, menus) cost three times what the blocks do, too much beside a
 * plan in the 10 ms of CPU the connector's Worker has.
 */
function fromFirstBlock(html: string): string {
  const block = html.search(BLOCK_TAG);
  return block < 0 ? html : html.slice(block);
}

/** The canteens of the overview the app knows. A page without a single one of them is `unrecognised`. */
export function readOpenings(html: string): OpeningsRead {
  const canteens: Partial<Record<CanteenId, CanteenOpening>> = {};
  for (const block of findAll(parseHtml(fromFirstBlock(html)), (element) => hasClass(element, "opening_hours"))) {
    const title = cleanLine(textOf(findFirst(block, (element) => hasClass(element, "title"))));
    const known = CANTEENS.find((canteen) => canteen.hoursTitle === title);
    if (!known) continue;
    const lines = findAll(block, (element) => hasClass(element, "opening_hours--time"))
      .slice(0, MAX_LINES)
      .map((row) => {
        const [label = "", ...texts] = findAll(row, (element) => element.name === "div").map((cell) =>
          truncate(cleanLine(textOf(cell)), TEXT_MAX),
        );
        return { label, text: texts.join(" ") };
      })
      .filter((line) => line.label || line.text);
    if (lines.length) canteens[known.id] = openingOf(lines);
  }
  return Object.keys(canteens).length ? { kind: "openings", canteens } : { kind: "unrecognised" };
}

/** The overview that has `canteen`, through a `mensa` session; it names the other canteens of its kind too. */
export async function fetchOpenings(session: Session, canteen: Canteen): Promise<OpeningsResult> {
  const page = await fetchFrom(session, { url: canteen.hoursSource.url, maxBytes: OPENINGS_MAX_BYTES, signal: null });
  return page.kind === "page" ? readOpenings(page.body) : page;
}
