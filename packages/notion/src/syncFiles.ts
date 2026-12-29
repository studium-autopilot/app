/**
 * ILIAS's documents, one page each with the file open on it: only to Notion, never back. A new version takes the old one's place,
 * and what the student wrote on the page stays. A file Notion doesn't take (its size, its kind) stands there as a link to ILIAS
 * and says why. The app never deletes a page: a file that left ILIAS is still the student's.
 */
import type { IsoDate } from "@studium-autopilot/core";
import { NotionStop } from "./client";
import { sendAs, viewerOf } from "./fileKinds";
import { byKey } from "./incoming";
import type { FileRow, NotionWords } from "./model";
import type { Part } from "./part";
import { value } from "./properties";
import { remoteRows } from "./remote";
import { changed, fileValues, type Values } from "./rowValues";
import type { KnownFile } from "./state";
import { showOn, viewerBlock } from "./viewer";

/** The row's id and the version it holds, so another device knows both; the id may have an `@` of its own. */
const keyOf = (id: string, version: string | null) => `${id}@${version ?? ""}`;
function readKey(key: string): { id: string; version: string | null } {
  const at = key.lastIndexOf("@");
  return at < 0 ? { id: key, version: null } : { id: key.slice(0, at), version: key.slice(at + 1) || null };
}

type SendAs = NonNullable<ReturnType<typeof sendAs>>;

/** One file's turn: what is known of its page, and what is to be handed over (`as`), if anything. */
interface Turn {
  file: FileRow;
  page: string | undefined;
  /** The version Notion holds. */
  sent: string | null;
  before: KnownFile | undefined;
  as: SendAs | null;
  /** Why only a link is there. */
  why: string | undefined;
  refused: KnownFile["refused"];
}

function turnOf(
  file: FileRow,
  page: string | undefined,
  sent: string | null,
  before: KnownFile | undefined,
  { limit, today, words }: { limit: number; today: IsoDate; words: NotionWords },
): Turn {
  const as = sendAs(file.name);
  const refused = before?.refused?.version === file.version ? before.refused : undefined;
  const why =
    as === null
      ? words.notTaken
      : file.version === null
        ? words.notHere
        : file.size > limit
          ? words.tooLarge
          : refused?.day === today
            ? words.refused
            : undefined;
  return { file, page, sent, before, as: why === undefined && file.version !== sent ? as : null, why, refused };
}

export async function syncFiles(part: Part<"files">): Promise<void> {
  const { client, deps, known, mark } = part;
  const { words } = deps;
  const list = (await remoteRows(client, part.source, part.names)).map((row) => ({ ...row, ...readKey(row.key) }));
  const there = byKey(
    list.map((row) => ({ ...row, key: row.id })),
    (id) => known()[id]?.page,
  ).rows;
  const onPage = new Map(list.map((row) => [row.page, row]));
  await part.dropDeleted(there);
  const me = await part.me();
  const { today } = deps.rows();
  const files = await deps.files();

  /** The upload's id; null where Notion refuses this very file, whatever the reason: its page still gets the link. */
  async function handOver(as: SendAs, bytes: Uint8Array): Promise<string | null> {
    try {
      return await client.upload({ ...as, bytes });
    } catch (error) {
      if (!(error instanceof NotionStop) || error.reason !== "refused") throw error;
      deps.refused(error.code);
      return null;
    }
  }

  const turns = files.flatMap((file) => {
    const before = known()[file.id];
    if (before?.page === null) return [];
    const page = before?.page ?? there.get(file.id)?.page;
    const sent = before ? before.sent : page === undefined ? null : (onPage.get(page)?.version ?? null);
    return [turnOf(file, page, sent, before, { limit: me.largest, today, words })];
  });
  part.expect(turns.filter(({ as, page }) => as !== null || page === undefined).length);

  for (const { file, page, sent, before, as, ...turn } of turns) {
    let { why, refused } = turn;
    let upload: string | null = null;
    if (as !== null) {
      const bytes = await deps.content(file.id);
      // Not readable now (still in iCloud): the next sync has it.
      if (bytes === null || bytes.length === 0) continue;
      // The student's annotations can take it over the limit ILIAS's file kept.
      if (bytes.length > me.largest) why = words.tooLarge;
      else {
        upload = await handOver(as, bytes);
        if (upload === null) {
          why = words.refused;
          if (file.version !== null) refused = { version: file.version, day: today };
        }
      }
    }
    // The file once taken stays there, also when a later version isn't: the hint says that ILIAS has a newer one.
    const hint = file.hint ?? why;
    const row: FileRow = { ...file, ...(hint === undefined ? {} : { hint }) };
    const all = fileValues(row);
    // Found again: the title may be the student's own by now.
    const { title: _title, ...found } = all;
    const facts = before ? changed(all, fileValues(before.row)) : page === undefined ? all : found;
    const next = {
      row,
      sent: upload === null ? sent : file.version,
      ...(upload === null && refused ? { refused } : {}),
    };
    if (upload === null && before && !Object.keys(facts).length) {
      if (refused !== before.refused) mark(file.id, { page: before.page, ...next });
      continue;
    }
    await part.attempt(async () => {
      const values: Values = {
        ...facts,
        ...(upload !== null ? { file: value.file(upload, file.name) } : {}),
        ...(upload !== null || page === undefined ? { key: value.text(keyOf(file.id, next.sent)) } : {}),
      };
      const viewer = upload === null || as === null ? null : viewerOf(as.type);
      const shown = viewer !== null && upload !== null ? { viewer, upload } : null;
      let made = page;
      if (made === undefined) made = await part.create(values, shown ? [viewerBlock(shown.viewer, shown.upload)] : []);
      else {
        // The view first: `sent` and the key say that all of it is there, so a sync cut off in between does it again.
        if (shown)
          await showOn(
            client,
            me,
            { id: made, made: onPage.get(made)?.createdAt },
            shown.viewer,
            shown.upload,
            sent === null,
          );
        await part.update(made, values);
      }
      mark(file.id, { page: made, ...next });
    });
    // An upload is worth more than the write that remembers it.
    if (upload !== null) await part.keep();
  }
}
