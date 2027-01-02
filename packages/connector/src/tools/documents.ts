/** `documents`: what is new or changed on ILIAS, titles and links only; the files themselves stay on the phone. */
import { addDays, berlinToday } from "@studium-autopilot/core";
import { partnerNote } from "../notes";
import { ERRORS, FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { matches, resolveModules } from "./modules";
import { fitList, toolError } from "./result";
import { A, B, compact, O, output, personal, S } from "./rows";
import type { ToolDefinition } from "./types";

const pages = (ranges: readonly (readonly [number, number])[] | undefined) =>
  ranges?.length ? ranges.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(", ") : undefined;

export const documents: ToolDefinition = {
  name: "documents",
  ...TOOL_TEXT.documents,
  personal: true,
  params: {
    module: { kind: "module", description: FIELD_TEXT.module },
    days: { kind: "integer", min: 1, max: 180, fallback: 14, description: FIELD_TEXT.documentDays },
  },
  outputSchema: output(
    { as_of: O, since: S, files: A, items: A, course_pages: A, note: S, clamped: B, truncated: B, next: S },
    ["as_of", "since"],
  ),
  run(args, { record, clock }) {
    const snapshot = record.snapshot;
    const found = snapshot.documents;
    if (!found) {
      const omitted = snapshot.omitted?.includes("documents");
      return {
        ok: false,
        error: toolError(
          "not_available",
          omitted ? ERRORS.omitted("new ILIAS documents", "Unterlagen") : ERRORS.noUniLogin("ILIAS documents"),
        ),
      };
    }
    const filter = resolveModules(args.modules("module"), snapshot);
    if (!filter.ok) return filter;
    const days = args.integer("days");
    const since = addDays(berlinToday(clock), 1 - days);
    const keep = (row: { date: string; module?: string }) => row.date >= since && matches(filter.codes, row.module);
    const body = compact({
      since,
      files: found.files.filter(keep).map((file) =>
        compact({
          title: file.title,
          module: file.module,
          folder: file.folder,
          kind: file.kind,
          changed_pages: pages(file.changedPages),
          date: file.date,
          link: file.link,
        }),
      ),
      items: found.items
        .filter(keep)
        .map((item) =>
          compact({ kind: item.kind, title: item.title, module: item.module, date: item.date, link: item.link }),
        ),
      course_pages: found.coursePages.filter(keep).map((page) =>
        compact({
          course: page.course,
          module: page.module,
          excerpt: page.excerpt,
          date: page.date,
          link: page.link,
        }),
      ),
      note: partnerNote(snapshot.profile.programme.id),
      clamped: args.clamped,
    });
    const value = fitList(personal(record, clock.now(), body), "files", () => NEXT.narrow("documents"));
    return { ok: true, value };
  },
};
