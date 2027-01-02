/** What the screens show of a container's rows, to tell whether a listing says anything new to the student. */
import { containersIn, documentsIn, itemsIn, type DocumentTree } from "./tree";

/**
 * Everything of a container's folders, files and items that a listing can change on a screen, also where it is no change for the
 * revisit schedule (an edited description, a forum's unread count, the order). A file's link isn't in it: a page video's carries
 * a new token every time.
 */
export function shownRows(tree: DocumentTree, id: string): string {
  return JSON.stringify([
    containersIn(tree, id).map((row) => [
      row.id,
      row.title,
      row.description,
      row.hint,
      row.blockTitle,
      row.position,
      row.removedAt,
    ]),
    documentsIn(tree, id).map((row) => [
      row.id,
      row.title,
      row.description,
      row.properties,
      row.blockTitle,
      row.position,
      row.removedAt,
    ]),
    itemsIn(tree, id),
  ]);
}
