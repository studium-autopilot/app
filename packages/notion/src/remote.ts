/** The rows as they stand in Notion now, read page by page with only the properties the sync compares. */
import type { IsoDate } from "@studium-autopilot/core";
import { isJson, type Json, type NotionClient } from "./client";
import type { PropName } from "./model";
import { read } from "./properties";
import type { PropNames } from "./structure";

export interface RemoteRow {
  page: string;
  key: string;
  createdAt: string;
  title: string;
  done: boolean;
  day: IsoDate | undefined;
  /** "10:15" where the row has an hour. */
  hour: string | undefined;
  /** Null: a word the app doesn't know, the student's own. */
  module: string | null | undefined;
  place: string;
  hint: string;
}

const READ: readonly PropName[] = ["title", "key", "done", "when", "module", "place", "hint"];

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
    for (const page of Array.isArray(answer.results) ? answer.results.filter(isJson) : []) {
      if (typeof page.id !== "string" || !isJson(page.properties) || page.in_trash === true) continue;
      const properties = page.properties;
      const of = (prop: PropName): Json | undefined => {
        const name = names[prop];
        const property = name === undefined ? undefined : properties[name];
        return isJson(property) ? property : undefined;
      };
      const date = of("when")?.date;
      const start = isJson(date) ? date.start : undefined;
      rows.push({
        page: page.id,
        key: read.text(of("key")),
        createdAt: typeof page.created_time === "string" ? page.created_time : "",
        title: read.text(of("title")),
        done: read.checkbox(of("done")),
        day: read.day(of("when")),
        hour: typeof start === "string" && start.length > 10 ? start.slice(11, 16) : undefined,
        module: read.option(of("module")),
        place: read.text(of("place")),
        hint: read.text(of("hint")),
      });
    }
    cursor = answer.has_more === true && typeof answer.next_cursor === "string" ? answer.next_cursor : null;
  } while (cursor !== null);
  return rows;
}
