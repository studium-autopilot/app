/**
 * The block that shows a file on its page. The student may have moved the app's into a column or below their notes, taken it away,
 * or put files of their own beside it, as may others they share the page with: only the app's own is ever changed, known by who
 * made it.
 */
import { isJson, type Json, type NotionClient } from "./client";
import type { Me } from "./part";

const VIEWERS = ["pdf", "image"] as const;
export type Viewer = (typeof VIEWERS)[number];

export const viewerBlock = (viewer: Viewer, upload: string): Json => ({
  object: "block",
  type: viewer,
  [viewer]: { type: "file_upload", file_upload: { id: upload } },
});

/** Pages of their own inside this one are the student's business. */
const APART = new Set(["child_page", "child_database"]);

/** The first block that shows a file and is by one of `makers`, in columns and toggles too. */
async function viewerBy(client: NotionClient, page: string, makers: readonly unknown[]) {
  const parents = [page];
  for (let parent = parents.shift(); parent !== undefined; parent = parents.shift()) {
    let after = "";
    do {
      const answer = await client.find(`blocks/${parent}/children?page_size=100${after}`);
      for (const one of Array.isArray(answer?.results) ? answer.results.filter(isJson) : []) {
        if (typeof one.id !== "string") continue;
        if (one.has_children === true && !APART.has(String(one.type))) parents.push(one.id);
        const viewer = VIEWERS.find((type) => type === one.type);
        if (viewer && isJson(one.created_by) && makers.includes(one.created_by.id)) return { id: one.id, viewer };
      }
      after = answer?.has_more === true ? `&start_cursor=${encodeURIComponent(String(answer.next_cursor))}` : "";
    } while (after !== "");
  }
  return null;
}

/**
 * Shows `now` where the page shows the version before; null where the new version is of a kind that is only attached. The app's own
 * block is one this connection made, or the one that made the page, where that isn't the student: another device's. Where it is
 * gone, the student took it away and it stays away, unless this is the `first` file the page gets: it had only a link until now.
 */
export async function showOn(
  client: NotionClient,
  { id, owner }: Me,
  page: { id: string; madeBy: string | null },
  now: { viewer: Viewer; upload: string } | null,
  first: boolean,
): Promise<void> {
  const own = await viewerBy(client, page.id, page.madeBy === null || page.madeBy === owner ? [id] : [id, page.madeBy]);
  if (now !== null && own?.viewer === now.viewer) {
    await client.send("PATCH", `blocks/${own.id}`, { [now.viewer]: { file_upload: { id: now.upload } } });
    return;
  }
  // A PDF that is an image now: Notion can't turn one block into the other.
  if (now !== null && (own || first))
    await client.send("PATCH", `blocks/${page.id}/children`, {
      children: [viewerBlock(now.viewer, now.upload)],
      position: { type: "start" },
    });
  if (own) await client.send("PATCH", `blocks/${own.id}`, { in_trash: true });
}
