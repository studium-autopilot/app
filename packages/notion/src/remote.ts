/** The rows as they stand in Notion now, read page by page with only the properties the sync compares. */
import type { IsoDate } from "@studium-autopilot/core";
import { isJson, NotionStop, type Json, type NotionClient } from "./client";
import type { PropName } from "./model";
import { read } from "./properties";
import type { PropNames } from "./structure";

export interface RemoteRow {
  page: string;
  key: string;
  createdAt: string;
  /** The user or connection that made the page. */
  createdBy: string | null;
  title: string;
  done: boolean;
  day: IsoDate | undefined;
  /** Its start and end (`read.span`). */
  span: string;
  /** Null: a word the app doesn't know, the student's own. */
  module: string | null | undefined;
  kind: string | undefined;
  place: string;
  hint: string;
  link: string | null;
}

const READ: readonly PropName[] = ["title", "key", "done", "when", "module", "kind", "place", "hint", "link"];

export async function remoteRows(client: NotionClient, source: string, names: PropNames): Promise<RemoteRow[]> {
  const wanted = READ.flatMap((prop) => (names[prop] === undefined ? [] : [names[prop]]));
  const query = wanted.map((name) => `filter_properties=${encodeURIComponent(name)}`).join("&");
  const rows: RemoteRow[] = [];
  let cursor: string | null = null;
  do {
    const answer: Json = await client.send("POST", `data_sources/${source}/query?${query}`, {
      page_size: 100,
      // Rows in the order they were made, so a page turned while the student adds one skips none.
      sorts: [{ timestamp: "created_time", direction: "ascending" }],
      ...(cursor === null ? {} : { start_cursor: cursor }),
    });
    // Notion ends a very long list early and says so only here: the rows it left out would look deleted.
    if (isJson(answer.request_status) && answer.request_status.type === "incomplete")
      throw new NotionStop("refused", "incomplete_query");
    for (const page of Array.isArray(answer.results) ? answer.results.filter(isJson) : []) {
      if (typeof page.id !== "string" || !isJson(page.properties) || page.in_trash === true) continue;
      const properties = page.properties;
      const of = (prop: PropName): Json | undefined => {
        const name = names[prop];
        const property = name === undefined ? undefined : properties[name];
        return isJson(property) ? property : undefined;
      };
      rows.push({
        page: page.id,
        key: read.text(of("key")),
        createdAt: typeof page.created_time === "string" ? page.created_time : "",
        createdBy: isJson(page.created_by) && typeof page.created_by.id === "string" ? page.created_by.id : null,
        title: read.text(of("title")),
        done: read.checkbox(of("done")),
        day: read.day(of("when")),
        span: read.span(of("when")),
        module: read.option(of("module")),
        kind: read.option(of("kind")),
        place: read.text(of("place")),
        hint: read.text(of("hint")),
        link: read.url(of("link")),
      });
    }
    cursor = answer.has_more === true && typeof answer.next_cursor === "string" ? answer.next_cursor : null;
  } while (cursor !== null);
  return rows;
}

/** What Notion fills in by itself: no work of the student's. */
const COMPUTED = new Set([
  "formula",
  "rollup",
  "created_time",
  "created_by",
  "last_edited_time",
  "last_edited_by",
  "unique_id",
  "button",
  "verification",
]);

/** Whether a column of the student's own holds something on this page. */
export function hasOwnValues(page: Json, names: PropNames): boolean {
  const ours = new Set<string>(Object.values(names));
  return Object.entries(isJson(page.properties) ? page.properties : {}).some(([name, property]) => {
    if (ours.has(name) || !isJson(property) || COMPUTED.has(String(property.type))) return false;
    const held = property[String(property.type)];
    return Array.isArray(held) ? held.length > 0 : held !== null && held !== undefined && held !== "" && held !== false;
  });
}

/** The page's title now. */
export function titleNow(page: Json, names: PropNames): string {
  const title = isJson(page.properties) && names.title !== undefined ? page.properties[names.title] : undefined;
  return read.text(isJson(title) ? title : undefined);
}
