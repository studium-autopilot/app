/**
 * The block that shows a file on its page. The student may have moved the app's into a column or below their notes, taken it away,
 * or put files of their own beside it: only the app's own is ever changed, known by who made it.
 */
import { isJson, type Json, type NotionClient } from "./client";
import type { Me } from "./me";

export type Viewer = "pdf" | "image";

export const viewerBlock = (viewer: Viewer, upload: string): Json => ({
  object: "block",
  type: viewer,
  [viewer]: { type: "file_upload", file_upload: { id: upload } },
});

interface Shown {
  id: string;
  by: string | null;
  at: string;
}

/** Pages of their own inside this one are the student's business. */
const APART = new Set(["child_page", "child_database"]);

/** Every block of the kind that holds a file, in columns and toggles too; it stops at one `me` made. */
async function viewersOn(client: NotionClient, page: string, viewer: Viewer, me: Me): Promise<Shown[]> {
  const found: Shown[] = [];
  const parents = [page];
  for (let parent = parents.shift(); parent !== undefined; parent = parents.shift()) {
    let cursor: string | null = null;
    do {
      const after: string = cursor === null ? "" : `&start_cursor=${encodeURIComponent(cursor)}`;
      const answer: Json | null = await client.find(`blocks/${parent}/children?page_size=100${after}`);
      for (const one of Array.isArray(answer?.results) ? answer.results.filter(isJson) : []) {
        if (typeof one.id !== "string") continue;
        if (one.has_children === true && !APART.has(String(one.type))) parents.push(one.id);
        const held = one[viewer];
        if (one.type !== viewer || !isJson(held) || held.type !== "file") continue;
        const by = isJson(one.created_by) && typeof one.created_by.id === "string" ? one.created_by.id : null;
        const shown = { id: one.id, by, at: typeof one.created_time === "string" ? one.created_time : "" };
        if (by !== null && by === me.id) return [shown];
        found.push(shown);
      }
      cursor = answer?.has_more === true && typeof answer.next_cursor === "string" ? answer.next_cursor : null;
    } while (cursor !== null);
  }
  return found;
}

/**
 * The app's own among them: made by this connection, else by another device's, which is nobody Notion calls the student and came
 * with the page or is the only one. Null where that isn't certain.
 */
function ownOf(shown: readonly Shown[], me: Me, pageMade: string | undefined): string | null {
  const mine = shown.find(({ by }) => by !== null && by === me.id);
  if (mine) return mine.id;
  const others = shown.filter(({ by }) => me.owner !== null && by !== null && by !== me.owner);
  const first = others.find(({ at }) => at === pageMade) ?? (others.length === 1 ? others[0] : undefined);
  return first?.id ?? null;
}

/**
 * Shows `upload` where the page shows the version before. Where the app's block is gone, the student took it away and it stays
 * away, unless this is the `first` file the page gets: it had only a link until now.
 */
export async function showOn(
  client: NotionClient,
  me: Me,
  page: { id: string; made: string | undefined },
  viewer: Viewer,
  upload: string,
  first: boolean,
): Promise<void> {
  const own = ownOf(await viewersOn(client, page.id, viewer, me), me, page.made);
  if (own !== null) await client.send("PATCH", `blocks/${own}`, { [viewer]: { file_upload: { id: upload } } });
  else if (first)
    await client.send("PATCH", `blocks/${page.id}/children`, {
      children: [viewerBlock(viewer, upload)],
      position: { type: "start" },
    });
}
