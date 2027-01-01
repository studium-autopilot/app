/**
 * ILIAS's documents, one page each with the file open on it: only to Notion, never back. A new version takes the old one's place,
 * and what the student wrote on the page stays. A file Notion doesn't take (its size, its kind) stands there as a link to ILIAS
 * and says why. The app never deletes a page: a file that left ILIAS is still the student's.
 */
import { NotionStop } from "./client";
import { sendAs, viewerOf } from "./fileKinds";
import { byId } from "./incoming";
import type { FileRow } from "./model";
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

export async function syncFiles(part: Part<"files">): Promise<void> {
  const { client, deps, known, mark } = part;
  const { words } = deps;
  const list = (await remoteRows(client, part.source, part.names)).map((row) => ({ ...row, ...readKey(row.key) }));
  const there = byId(list, (id) => known()[id]?.page).rows;
  await part.match(there);
  const me = await part.me();

  /** Why only a link to the file goes. */
  const reasonOf = (file: FileRow, before: KnownFile | undefined): string | undefined => {
    if (sendAs(file.name) === null) return words.notTaken;
    if (file.version === null) return words.notHere;
    if (file.size > me.largest) return words.tooLarge;
    return file.version === before?.refused ? words.refused : undefined;
  };
  /** The upload, and the block that shows it where its kind has one; null where Notion refuses this very file. */
  async function handOver(name: string, bytes: Uint8Array) {
    const as = sendAs(name);
    if (as === null) return null;
    try {
      const id = await client.upload({ ...as, bytes });
      const viewer = viewerOf(as.type);
      return { id, shown: viewer && { viewer, upload: id } };
    } catch (error) {
      if (!(error instanceof NotionStop) || error.reason !== "refused") throw error;
      deps.refused(error.code);
      return null;
    }
  }

  const turns = (await deps.files()).flatMap((file) => {
    const before = known()[file.id];
    const found = there.get(file.id);
    // What the page says it holds: the student's other device may have sent this version already.
    const sent = found ? found.version : (before?.sent ?? null);
    const why = reasonOf(file, before);
    return before?.page === null
      ? []
      : [{ file, before, found, sent, why, due: why === undefined && file.version !== sent }];
  });
  part.expect(turns.filter(({ due, before, found }) => due || !(before ?? found)).length);

  for (const { file, before, found, sent, due, ...turn } of turns) {
    const page = before?.page ?? found?.page;
    let { why } = turn;
    let upload: Awaited<ReturnType<typeof handOver>> = null;
    if (due) {
      const bytes = await deps.content(file.id);
      // Not readable now (still in iCloud): the next sync has it.
      if (!bytes?.length) continue;
      // The student's annotations can take it over the limit ILIAS's file kept.
      if (bytes.length > me.largest) why = words.tooLarge;
      else {
        upload = await handOver(file.name, bytes);
        if (upload === null) why = words.refused;
      }
    }
    // The file once taken stays there, also when a later version isn't: the hint says that ILIAS has a newer one.
    const hint = file.hint ?? why;
    const row: FileRow = { ...file, ...(hint === undefined ? {} : { hint }) };
    const next = {
      row,
      sent: upload ? file.version : sent,
      ...(why === words.refused && file.version !== null ? { refused: file.version } : {}),
    };
    // Found again: the title may be the student's own by now.
    const all = fileValues(row);
    const { title: _title, ...rest } = all;
    const facts = before ? changed(all, fileValues(before.row)) : page === undefined ? all : rest;
    if (before && page !== undefined && !upload && !Object.keys(facts).length) {
      mark(file.id, { page, ...next });
      continue;
    }
    await part.attempt(async () => {
      const values: Values = {
        ...facts,
        ...(upload ? { file: value.file(upload.id, file.name) } : {}),
        ...(upload || page === undefined ? { key: value.text(keyOf(file.id, next.sent)) } : {}),
      };
      let made = page;
      if (made === undefined)
        made = await part.create(values, upload?.shown ? [viewerBlock(upload.shown.viewer, upload.id)] : []);
      else {
        // The view first: `sent` and the key say that all of it is there, so a sync cut off in between does it again.
        if (upload && (upload.shown || sent !== null))
          await showOn(client, me, { id: made, madeBy: found?.createdBy ?? null }, upload.shown, sent === null);
        await part.update(made, values);
      }
      mark(file.id, { page: made, ...next });
    });
    // An upload is worth more than the write that remembers it.
    if (upload) await part.keep();
  }
}
