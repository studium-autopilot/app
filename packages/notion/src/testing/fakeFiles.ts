/** The stand-in's files: taken as Notion takes them, by extension and up to the workspace's limit, and shown by a block on a page. */
import type { NotionRequest } from "../client";
import { only, refuse, type FakePage, type Json } from "./fakeValues";

export interface FakeFile {
  name: string;
  type: string;
  bytes: Uint8Array | null;
  /** Of a file sent in parts: those that came, until it is complete. */
  parts?: (Uint8Array | undefined)[];
}

const MB = 1024 * 1024;
const TAKEN = /\.(?:pdf|txt|csv|md|docx?|xlsx?|pptx?|zip|png|jpe?g|gif|webp|mp3|wav)$/i;

export function fakeFiles(newId: () => string, pages: ReadonlyMap<string, FakePage>) {
  const files = new Map<string, FakeFile>();
  const self = {
    files,
    /** The Education Plan's. */
    limit: 5 * 1024 * MB,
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
        type,
        [type]: { type: "file", file: { url: `https://files.example.org/${id}` } },
      };
    },
    /** The answer to a request about files and blocks; undefined when it is about something else. */
    answer({ method, path, file }: NotionRequest, sent: Json): Json | null | undefined {
      const [kind = "", id = "", rest = ""] = (path.split("?")[0] ?? "").split("/");
      if (method === "GET" && path === "users/me")
        return { object: "user", bot: { workspace_limits: { max_file_upload_size_in_bytes: self.limit } } };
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
        for (const page of pages.values()) {
          const at = page.blocks.findIndex((one) => one.id === id);
          if (at < 0) continue;
          const old = page.blocks[at] as Json;
          only(sent, [String(old.type)], "block");
          page.blocks[at] = { ...self.block({ type: old.type, ...sent }), id };
          return page.blocks[at] as Json;
        }
        return null;
      }
      return undefined;
    },
  };
  return self;
}
