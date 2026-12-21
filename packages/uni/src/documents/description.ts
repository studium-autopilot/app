/**
 * A container's description in full. In its parent's list ILIAS shows only a shortened text (about 125 characters, cut with "…");
 * the container's own page shows the whole description under its title (`ContainerListing.description`). The row keeps the full
 * text as its `description` and the page's text as `pageDescription`, so the parent's next listing never puts the cut text back,
 * whichever of the two ILIAS listed last.
 */
import type { ContainerRow } from "./types";

const CUT_MARK = /\s*(…|\.\.\.)$/;
const normal = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * What the row shows, from the parent's list text and the page's own description: the page's when the list text is a cut of it
 * (the list text without its trailing "…" begins it), else the list text, which ILIAS then wrote differently.
 */
export function fullDescription(listText: string, pageText: string): string {
  return pageText !== "" && normal(pageText).startsWith(normal(listText).replace(CUT_MARK, "")) ? pageText : listText;
}

/**
 * The description after the container's own listing. A row that shows its page's earlier text had a list text that agreed with it,
 * so the page's current text decides. A page that shows none keeps what the row has: the parent's listing says whether it is gone.
 */
export function ownListingDescription(
  row: Pick<ContainerRow, "description" | "pageDescription">,
  pageText: string,
): string {
  if (pageText === "") return row.description;
  if (row.pageDescription !== "" && row.description === row.pageDescription) return pageText;
  return fullDescription(row.description, pageText);
}
