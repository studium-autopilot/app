/** The stand-in's files: taken as Notion takes them, by extension and up to the workspace's limit, and shown by a block on a page. */
import type { NotionRequest } from "../client";
import { APP, only, refuse, STUDENT, type FakePage, type Json } from "./fakeValues";

export interface FakeFile {
  name: string;
  type: string;
  bytes: Uint8Array | null;
  /** Of a file sent in parts: those that came, until it is complete. */
  parts?: (Uint8Array | undefined)[];
}

const MB = 1024 * 1024;
/** Of its list of supported types (developers.notion.com › Working with files and media), those a course may have. */
const TAKEN = new RegExp(
  `\\.(?:${[
    "pdf|txt|csv|tsv|md|json|xml|html?|css|js|py|ya?ml|ics|rtf|epub|docx?|dotx?|xlsx?|xltx?|pptx?|pps|potx?|od[tsp]",
    "zip|7z|rar|tar|gz|bz2|png|jpe?g|gif|webp|svg|heic|tiff?|bmp|avif|mp3|m4a|wav|ogg|aac|flac|wma|mp4|mov|webm",
  ].join("|")})$`,
  "i",
);

/** A block's own blocks, as in a column or a toggle. */
const inside = (block: Json) => (block.children ?? []) as Json[];

export function fakeFiles(newId: () => string, pages: ReadonlyMap<string, FakePage>, now: () => string) {
  const files = new Map<string, FakeFile>();
  /** Every list of blocks: a page's, and those inside a block. */
  const lists = function* (): Generator<{ of: string; blocks: Json[] }> {
    for (const page of pages.values()) {
      const open = [{ of: page.id, blocks: page.blocks }];
      for (let list = open.shift(); list; list = open.shift()) {
        yield list;
        open.push(...list.blocks.map((one) => ({ of: String(one.id), blocks: inside(one) })));
      }
    }
  };
  const self = {
    files,
    /** The Education Plan's. */
    limit: 5 * 1024 * MB,
    /** Refuses every upload. */
    refuses: false,
    has: (id: string) => files.get(id)?.bytes != null,
    /** The file a property's or a block's address stands for. */
    at: (url: unknown) => files.get(String(url).split("/").at(-1) ?? ""),
    block(sent: Json): Json {
      const type = String(sent.type);
      const viewer = sent[type] as Json;
      if (type !== "pdf" && type !== "image") return { ...sent, id: newId() };
      const id = String((viewer.file_upload as Json).id);
      if (!self.has(id)) refuse("block: no such upload");
      return {
        object: "block",
        id: newId(),
        created_time: now(),
        created_by: APP,
        type,
        [type]: { type: "file", file: { url: `https://files.example.org/${id}` } },
      };
    },
    /** A file the student, or `by`, put on a page themselves. */
    own(name: string, by: Json = STUDENT): Json {
      const id = newId();
      files.set(id, { name, type: "application/pdf", bytes: new TextEncoder().encode(name) });
      return { ...self.block({ type: "pdf", pdf: { file_upload: { id } } }), created_by: by };
    },
    /** The answer to a request about files and blocks; undefined when it is about something else. */
    answer({ method, path, file }: NotionRequest, sent: Json): Json | null | undefined {
      const [kind = "", id = "", rest = ""] = (path.split("?")[0] ?? "").split("/");
      if (method === "GET" && path === "users/me")
        return {
          object: "user",
          id: APP.id,
          bot: {
            owner: { type: "user", user: { id: STUDENT.id } },
            workspace_limits: { max_file_upload_size_in_bytes: self.limit },
          },
        };
      if (kind === "blocks" && rest === "children") {
        const list = [...lists()].find(({ of }) => of === id)?.blocks;
        if (!list) return null;
        if (method === "PATCH") {
          only(sent, ["children", "position"], "children");
          const made = (sent.children as Json[]).map(self.block);
          const position = (sent.position ?? { type: "end" }) as Json;
          const after = list.findIndex(({ id: one }) => one === (position.after_block as Json | undefined)?.id);
          if (position.type === "after_block" && after < 0) refuse("children: no such block");
          list.splice(position.type === "start" ? 0 : position.type === "end" ? list.length : after + 1, 0, ...made);
          return { results: made };
        }
        const query = new URLSearchParams(path.split("?")[1]);
        const from = Number(query.get("start_cursor") ?? 0);
        const to = from + Math.min(Number(query.get("page_size") ?? 100), 100);
        return {
          results: list.slice(from, to).map((one) => ({ ...one, has_children: inside(one).length > 0 })),
          has_more: to < list.length,
          next_cursor: to < list.length ? String(to) : null,
        };
      }
      if (method === "POST" && kind === "file_uploads" && rest === "send") {
        const made = files.get(id);
        if (!made) return null;
        if (!file || file.type !== made.type) return refuse("send: not the file that was announced");
        if (file.bytes.length > Math.min(self.limit, 20 * MB)) return refuse("send: too large");
        const { parts } = made;
        if (parts === undefined) {
          made.bytes = file.bytes;
          return { object: "file_upload", id, status: "uploaded" };
        }
        const { part = 0 } = file;
        if (part < 1 || part > parts.length) return refuse("send: no such part");
        if (part < parts.length && file.bytes.length < 5 * MB) return refuse("send: only the last part may be small");
        parts[part - 1] = file.bytes.slice();
        return { object: "file_upload", id, status: "pending" };
      }
      if (method === "POST" && kind === "file_uploads" && rest === "complete") {
        const made = files.get(id);
        if (!made) return null;
        const came = made.parts?.filter((part) => part !== undefined) ?? [];
        const size = came.reduce((sum, part) => sum + part.length, 0);
        if (!made.parts || came.length < made.parts.length) return refuse("complete: a part is missing");
        if (size > self.limit) return refuse("complete: too large");
        made.bytes = new Uint8Array(size);
        let at = 0;
        for (const part of came) {
          made.bytes.set(part, at);
          at += part.length;
        }
        return { object: "file_upload", id, status: "uploaded" };
      }
      if (method === "POST" && kind === "file_uploads") {
        only(sent, ["mode", "filename", "content_type", "number_of_parts"], "file upload");
        if (self.refuses) refuse("file upload: refused for the test");
        if (!TAKEN.test(String(sent.filename))) refuse("file upload: an extension that is not supported");
        const upload = newId();
        files.set(upload, {
          name: String(sent.filename),
          type: String(sent.content_type),
          bytes: null,
          ...(sent.mode === "multi_part" ? { parts: Array.from({ length: Number(sent.number_of_parts) }) } : {}),
        });
        return { object: "file_upload", id: upload, status: "pending" };
      }
      if (method === "PATCH" && kind === "blocks") {
        for (const { blocks } of lists()) {
          const at = blocks.findIndex((one) => one.id === id);
          if (at < 0) continue;
          const old = blocks[at] as Json;
          const type = String(old.type);
          if (sent.in_trash === true) {
            only(sent, ["in_trash"], "block");
            return blocks.splice(at, 1)[0] ?? null;
          }
          only(sent, [type], "block");
          return (blocks[at] = { ...old, [type]: self.block({ type, ...sent })[type] });
        }
        return null;
      }
      return undefined;
    },
  };
  return self;
}
