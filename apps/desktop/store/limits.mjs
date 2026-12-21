/**
 * Checks every field of `listing.de.md` and `certification-notes.md` against its Partner Center limit, so a pasted text is never
 * cut. A heading's comment names the limit: `<!-- limit: 10000 -->` for the whole block under it, `<!-- limit: 200 per line, 20
 * lines -->` for a list (each line, and how many). Prints file, field, limit and length; exit 1 when one is over.
 *
 *   node apps/desktop/store/limits.mjs
 *
 * Where the limits come from: Microsoft's checklist for Store submissions,
 * https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/create-app-submission (read 02.12.2026): Description
 * 10,000, What's new 1,500, features 200 each and 20, short description 1,000, keywords 40 each and 7 ("Maximum of 21 unique words
 * total among all terms"), copyright 200, developed by 255, and "Notes for certification", Character limit: 2,000. The MSIX pages
 * give the same numbers where they give any: …/msix/add-and-edit-store-listing-info for the description, what's new, features and
 * short description, and …/msix/add-additional-information (read 02.12.2026) for the keywords, "up to 7 keywords with a maximum of
 * 40 characters each, and … no more than 21 separate words across all keywords". So the search terms' limit is 40 on both; the
 * 21 words this doesn't count (`listing.de.md` says how many it has). …/msix/create-app-submission and
 * …/msix/manage-submission-options name the notes for certification without a limit, so the MSI/EXE page's 2,000 is the
 * documented one. No page gives one for the restricted capabilities' justification: `certification-notes.md` holds it to the
 * 2,000 of the notes beside it on the same page, an assumption the heading says.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// Characters as Partner Center counts them: code points, so "›" and "„" are one each; a line break as two, since a form sends CRLF.
const length = (s) => [...s].length + (s.match(/\n/g)?.length ?? 0);
let over = 0;
for (const file of ["listing.de.md", "certification-notes.md"]) {
  const text = readFileSync(join(here, file), "utf8").replace(/\r\n/g, "\n");
  for (const section of text.split(/^## /m).slice(1)) {
    const heading = section.slice(0, section.indexOf("\n"));
    const limit = /<!-- limit: (\d+)(?: per line, (\d+) lines)?[^>]*-->/.exec(heading);
    if (!limit) continue;
    const block = /```text\n([\s\S]*?)\n```/.exec(section);
    const field = `${file} › ${heading.replace(/<!--.*-->/, "").trim()}`;
    if (!block) {
      console.log(`${field}: empty`);
      continue;
    }
    const max = Number(limit[1]);
    if (limit[2]) {
      const lines = block[1].split("\n");
      const longest = Math.max(...lines.map(length));
      const bad = lines.length > Number(limit[2]) || longest > max;
      if (bad) over += 1;
      console.log(
        `${bad ? "OVER" : "ok  "} ${field}: ${lines.length} of ${limit[2]} lines, longest ${longest} of ${max}`,
      );
    } else {
      const n = length(block[1]);
      if (n > max) over += 1;
      console.log(`${n > max ? "OVER" : "ok  "} ${field}: ${n} of ${max}`);
    }
  }
}
process.exit(over > 0 ? 1 : 0);
