/**
 * The block that shows a file on its page. The student may have moved the app's into a column or below their notes, taken it away,
 * or put files of their own beside it, as may others they share the page with: only the app's own is ever changed, known by who
 * made it.
 */
import { isJson, type Json, type NotionClient } from "./client";
import type { Me } from "./me";

const VIEWERS = ["pdf", "image"] as const;
export type Viewer = (typeof VIEWERS)[number];

export const viewerBlock = (viewer: Viewer, upload: string): Json => ({
  object: "block",
  type: viewer,
  [viewer]: { type: "file_upload", file_upload: { id: upload } },
});

interface Shown {
  id: string;
  /** The page or block it stands in. */
  parent: string;
  viewer: Viewer;
  by: string | null;
}

/** Pages of their own inside this one are the student's business. */
const APART = new Set(["child_page", "child_database"]);

/** Every block that shows a file, in columns and toggles too; it stops at one `me` made that is a `viewer`. */
async function viewersOn(client: NotionClient, page: string, viewer: Viewer | null, me: Me): Promise<Shown[]> {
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
        const kind = VIEWERS.find((type) => type === one.type);
        const held = kind && one[kind];
        if (kind === undefined || !isJson(held) || held.type !== "file") continue;
        const by = isJson(one.created_by) && typeof one.created_by.id === "string" ? one.created_by.id : null;
        found.push({ id: one.id, parent, viewer: kind, by });
        if (kind === viewer && by !== null && by === me.id) return found;
      }
      cursor = answer?.has_more === true && typeof answer.next_cursor === "string" ? answer.next_cursor : null;
    } while (cursor !== null);
  }
  return found;
}

/** The page to show a file on; `madeBy` is who made it. */
export interface ShowPage {
  id: string;
  madeBy: string | null;
}

/**
 * Shows `now` where the page shows the version before; null where the new version is of a kind that is only attached. The app's own
 * block is one this connection made, or the one that made the page, where that isn't the student: another device's. Any other
 * stays as it is. Where the app's is gone, the student took it away and it stays away, unless this is the `first` file the page
 * gets: it had only a link until now.
 */
export async function showOn(
  client: NotionClient,
  me: Me,
  page: ShowPage,
  now: { viewer: Viewer; upload: string } | null,
  first: boolean,
): Promise<void> {
  const other = me.owner !== null && page.madeBy !== me.owner ? page.madeBy : null;
  const shown = await viewersOn(client, page.id, now?.viewer ?? null, me);
  const ownOf = (blocks: readonly Shown[]) =>
    blocks.find(({ by }) => by !== null && by === me.id) ?? blocks.find(({ by }) => by !== null && by === other);
  const own = ownOf(shown.filter(({ viewer }) => viewer === now?.viewer));
  // A PDF that is an image now: Notion can't turn one block into the other, so a new one takes its place.
  const old = ownOf(shown.filter(({ viewer }) => viewer !== now?.viewer));
  if (now !== null && own)
    await client.send("PATCH", `blocks/${own.id}`, { [now.viewer]: { file_upload: { id: now.upload } } });
  else if (now !== null && (old || first))
    await client.send("PATCH", `blocks/${old?.parent ?? page.id}/children`, {
      children: [viewerBlock(now.viewer, now.upload)],
      position: old ? { type: "after_block", after_block: { id: old.id } } : { type: "start" },
    });
  if (old) await client.send("PATCH", `blocks/${old.id}`, { in_trash: true });
}
