import {
  familyOf,
  partOptions,
  partSlot,
  programmeFamilies,
  searchProgrammes,
  type DegreeParts,
  type PartRole,
  type ProgrammeFamily,
} from "@studium-autopilot/core";
import {
  partSections,
  programmeGroups,
  renamedLine,
  rowNames,
  type PickerGroup,
  type PickerRow,
} from "../../../settings/profileChoices";
import { programmeHits } from "../../../settings/programmeHits";
import { programmePickerMatches } from "../../../settings/ProgrammePicker";
import {
  IN_APP_META,
  missingProgrammeNote,
  noProgrammeInAppText,
  noProgrammeText,
  OTHER_PROGRAMME_LABEL,
  programmeMoreText,
} from "../../../settings/programmeText";
import type { NameItem } from "../world/names";
import { splitName } from "./programmeName";

/** What a row of a list stands for. */
export type Picked =
  | { kind: "programme"; family: ProgrammeFamily; title: string }
  /** The degree's other subject; null for one the app doesn't have. */
  | { kind: "part"; family: ProgrammeFamily | null; title: string | null }
  /** "Mein Studiengang fehlt": its name is asked next, from every programme of the university. */
  | { kind: "missing" }
  | { kind: "named"; name: string };

export interface Listing {
  items: readonly NameItem[];
  picks: ReadonlyMap<string, Picked>;
  /** What is said under the last row: nothing found, more than shown, or what follows. */
  note: string | null;
}

interface Row {
  key: string;
  title: string;
  meta?: string | null;
  picked: Picked;
}
interface Section {
  key: string;
  label: string | null;
  rows: readonly Row[];
}

/** The rows as the ground lays them, and what each stands for. `last` stands at the end, in its own manner. */
function listing(sections: readonly Section[], last: Row | null, note: string | null): Listing {
  const items: NameItem[] = [];
  const picks = new Map<string, Picked>();
  for (const { key, label, rows } of sections) {
    if (label) items.push({ key: `label ${key}`, kind: "label", name: label });
    for (const row of rows) {
      items.push({ key: row.key, kind: "name", ...splitName(row.title), meta: row.meta ?? null });
      picks.set(row.key, row.picked);
    }
  }
  if (last) {
    items.push({ key: last.key, kind: "missing", name: last.title });
    picks.set(last.key, last.picked);
  }
  return { items, picks, note };
}

let groups: readonly PickerGroup[] | null = null;
/** Bachelor, Master, Lehramt, Nebenfach, each with its programmes: made once, the catalogs are in the app. */
export const degreeTabs = (): readonly PickerGroup[] => (groups ??= programmeGroups(programmeFamilies()));

/** The title is the programme's whole name; the row may leave out what its tab says already. */
const programmeRow = (row: PickerRow, title = row.name): Row => ({
  ...{ key: `${row.family.family} ${row.name}`, title, meta: renamedLine(row) },
  picked: { kind: "programme", family: row.family, title: row.name },
});

/** The app's programmes: a degree's, by faculty, or of every degree what the search finds. */
export function programmeListing({ tab, query }: { tab: number; query: string }): Listing {
  const missing: Row = { key: "missing", title: OTHER_PROGRAMME_LABEL, picked: { kind: "missing" } };
  const hits = programmeHits(query);
  if (hits) {
    const rows = hits.map((row) => programmeRow(row));
    return listing([{ key: "", label: null, rows }], missing, rows.length ? null : noProgrammeInAppText(query));
  }
  const sections = degreeTabs()[tab]?.sections ?? [];
  const names = rowNames(sections.flatMap((section) => section.rows.map((row) => row.name)));
  let at = 0;
  const said = sections.map(({ faculty, label, rows }) => ({
    ...{ key: faculty, label },
    rows: rows.map((row) => programmeRow(row, names[at++])),
  }));
  return listing(said, missing, null);
}

/** The subjects that go with the one chosen, in a degree made of two. */
export function partListing({ degree, query }: { degree: DegreeParts; query: string }): Listing {
  const slot = partSlot(degree.frame);
  const head = degree.parts[0];
  const missing: Row = {
    ...{ key: "missing", title: "Mein Fach fehlt" },
    picked: { kind: "part", family: null, title: null },
  };
  if (!slot || head === undefined) return listing([], missing, null);
  const rowOf = ({ name, family }: PickerRow): Row => ({
    ...{ key: `${family.family} ${name}`, title: name },
    picked: { kind: "part", family, title: name },
  });
  const sections = partSections(partOptions(degree.frame, slot, [head]));
  if (query.trim() === "")
    return listing(
      sections.map(({ faculty, label, rows }) => ({ key: faculty, label, rows: rows.map(rowOf) })),
      missing,
      null,
    );
  const all = sections.flatMap((section) => section.rows);
  const rows = searchProgrammes(query, Number.POSITIVE_INFINITY, all).hits.map(rowOf);
  return listing(
    [{ key: "", label: null, rows }],
    missing,
    rows.length ? null : `Kein Fach passt zu „${query.trim()}“.`,
  );
}

/** Every programme of the university, by its name: for the one the app doesn't have. `sends`: the app asks the developer for it. */
export function missingListing({ query, sends }: { query: string; sends: boolean }): Listing {
  if (query.trim() === "") return listing([], null, missingProgrammeNote(sends));
  const { hits, more } = programmePickerMatches(query, "");
  const rows = hits.map(({ name, inApp }): Row => {
    const family = inApp ? familyOf(inApp) : undefined;
    return family
      ? { key: name, title: name, meta: IN_APP_META, picked: { kind: "programme", family, title: name } }
      : { key: name, title: name, picked: { kind: "named", name } };
  });
  const note = rows.length === 0 ? noProgrammeText(query) : more ? programmeMoreText(more) : null;
  return listing([{ key: "", label: null, rows }], null, note);
}

/** What is asked over the second list. */
export const PART_QUESTION: Readonly<Record<PartRole, string>> = {
  major: "Welches zweite Hauptfach?",
  minor: "Welches Nebenfach?",
  subject: "Welches zweite Fach?",
  education: "Welche Bildungswissenschaften?",
};
