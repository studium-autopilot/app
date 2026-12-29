/**
 * ILIAS's documents, one page each with the file open on it: only to Notion, never back. A new version takes the old one's place,
 * and what the student wrote on the page stays. A file Notion doesn't take (its size, its kind) stands there as a link to ILIAS
 * and says why. The app never deletes a page: a file that left ILIAS is still the student's.
 */
import { isJson, type Json } from "./client";
import { sendAs, viewerOf } from "./fileKinds";
import { byKey } from "./incoming";
import type { FileRow } from "./model";
import type { Part } from "./part";
import { value } from "./properties";
import { remoteRows } from "./remote";
import { changed, fileValues } from "./rowValues";

/** The row's id and the version it holds, so another device knows both; the id may have an `@` of its own. */
const keyOf = (id: string, version: string | null) => `${id}@${version ?? ""}`;
function readKey(key: string): { id: string; version: string | null } {
  const at = key.lastIndexOf("@");
  return at < 0 ? { id: key, version: null } : { id: key.slice(0, at), version: key.slice(at + 1) || null };
}

/** The largest file the workspace takes: 5 GB on the Education Plan, 5 MB on the free one. */
async function largest(part: Part<"files">): Promise<number> {
  const me = await part.client.find("users/me");
  const limits = isJson(me?.bot) && isJson(me.bot.workspace_limits) ? me.bot.workspace_limits : {};
  const own = limits.max_file_upload_size_in_bytes;
  return typeof own === "number" ? own : Infinity;
}

const block = (viewer: "pdf" | "image", upload: string): Json => ({
  object: "block",
  type: viewer,
  [viewer]: { type: "file_upload", file_upload: { id: upload } },
});

/** Puts the new version where the page shows the old one; a viewer the student took away stays away. */
async function showNew(part: Part<"files">, page: string, viewer: "pdf" | "image", upload: string): Promise<void> {
  const answer = await part.client.find(`blocks/${page}/children?page_size=100`);
  const blocks = Array.isArray(answer?.results) ? answer.results.filter(isJson) : [];
  const old = blocks.find((one) => one.type === viewer && isJson(one[viewer]) && one[viewer].type === "file");
  if (typeof old?.id === "string")
    await part.client.send("PATCH", `blocks/${old.id}`, { [viewer]: { file_upload: { id: upload } } });
}

export async function syncFiles(part: Part<"files">): Promise<void> {
  const { client, deps, known, mark } = part;
  const { words } = deps;
  const list = (await remoteRows(client, part.source, part.names)).map((row) => ({ ...row, ...readKey(row.key) }));
  const there = byKey(
    list.map((row) => ({ ...row, key: row.id })),
    (id) => known()[id]?.page,
  ).rows;
  const versions = new Map(list.map((row) => [row.page, row.version]));
  await part.dropDeleted(there);
  const limit = await largest(part);
  const files = await deps.files();

  const plan = files.flatMap((file) => {
    const before = known()[file.id];
    if (before?.page === null) return [];
    const page = before?.page ?? there.get(file.id)?.page;
    const sent = before ? before.sent : page === undefined ? null : (versions.get(page) ?? null);
    const as = sendAs(file.name);
    const fits = file.version !== null && as !== null && file.size <= limit;
    // The file once taken stays there, also when a later version is too large: the hint says that ILIAS has a newer one.
    const why =
      as === null ? words.notTaken : file.version === null ? words.notHere : fits ? undefined : words.tooLarge;
    const hint = file.hint ?? why;
    const row: FileRow = { ...file, ...(hint === undefined ? {} : { hint }) };
    return [{ row, page, sent, before, as: fits && file.version !== sent ? as : null }];
  });
  part.expect(plan.filter(({ as, page }) => as !== null || page === undefined).length);

  for (const { row, page, sent, before, as } of plan) {
    const all = fileValues(row);
    // Found again: the title may be the student's own by now.
    const { title: _title, ...found } = all;
    const facts = before ? changed(all, fileValues(before.row)) : page === undefined ? all : found;
    if (as === null) {
      if (before && !Object.keys(facts).length) continue;
      await part.attempt(async () => {
        const key = page === undefined ? { key: value.text(keyOf(row.id, null)) } : {};
        if (page !== undefined) await part.update(page, facts);
        mark(row.id, { page: page ?? (await part.create({ ...facts, ...key })), row, sent });
      });
      continue;
    }
    const bytes = await deps.content(row.id);
    // Not readable now (still in iCloud): the next sync has it.
    if (bytes === null || bytes.length === 0 || bytes.length > limit) continue;
    await part.attempt(async () => {
      const upload = await client.upload({ ...as, bytes });
      const values = {
        ...facts,
        file: value.file(upload, row.name),
        key: value.text(keyOf(row.id, row.version)),
      };
      const viewer = viewerOf(as.type);
      let made = page;
      if (made === undefined) made = await part.create(values, viewer ? [block(viewer, upload)] : []);
      else {
        if (viewer) await showNew(part, made, viewer, upload);
        await part.update(made, values);
      }
      mark(row.id, { page: made, row, sent: row.version });
    });
    // An upload is worth more than the write that remembers it.
    await part.keep();
  }
}
