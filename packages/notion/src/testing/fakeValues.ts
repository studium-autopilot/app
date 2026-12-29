/** What the stand-in Notion holds, and its property values: checked as strictly as the real one does, and kept in the shape it answers with. */
export type Json = Record<string, unknown>;

export interface FakePage {
  id: string;
  parent: Json;
  created_time: string;
  created_by: Json;
  in_trash: boolean;
  properties: Record<string, Json>;
  blocks: Json[];
  url: string;
}
export interface FakeProperty {
  id: string;
  type: string;
  description: string | null;
}
export interface FakeSource {
  id: string;
  database: string;
  title: string;
  /** Its database's. */
  in_trash: boolean;
  properties: Record<string, FakeProperty>;
}
export interface FakeView {
  id: string;
  database: string;
  body: Json;
}

/** Who made a page or a block: the app, or the student who connected it. */
export const APP = { object: "user", id: "app" };
export const STUDENT = { object: "user", id: "student" };

export const TYPES = ["title", "date", "select", "rich_text", "checkbox", "url", "files"];
export class Refused extends Error {}
export const refuse = (why: string): never => {
  throw new Refused(why);
};
export const only = (body: Json, keys: readonly string[], where: string) => {
  for (const key of Object.keys(body)) if (!keys.includes(key)) refuse(`${where}: ${key} is unknown`);
};
export const plainText = (property: Json | undefined): string =>
  ((property?.title ?? property?.rich_text ?? []) as Json[]).map((part) => String(part.plain_text)).join("");

/** `sent` as Notion keeps and returns it; refused where it isn't a value of `type`. `uploaded`: whether a file is there. */
export const stored = (type: string, sent: Json, where: string, uploaded: (file: string) => boolean): Json => {
  only(sent, [type, "type"], where);
  const value = sent[type];
  if ((type === "title" || type === "rich_text") && (value as Json[]).length > 100)
    refuse(`${where} has too many pieces`);
  if (value === undefined) refuse(`${where} is a ${type}`);
  if (type === "title" || type === "rich_text")
    return {
      [type]: (value as Json[]).map((part) => {
        const content = String((part.text as Json).content);
        if (content.length > 2000) refuse(`${where} is too long`);
        return { ...part, plain_text: content };
      }),
    };
  if (type === "date" && value !== null) {
    const { start, end, time_zone: zone } = value as Json;
    only(value as Json, ["start", "end", "time_zone"], where);
    if (zone !== undefined && !String(start).includes("T")) refuse(`${where}: a day has no time zone`);
    if (end !== undefined && String(end) < String(start)) refuse(`${where} ends before it starts`);
    const at = (text: unknown) => (String(text).includes("T") ? `${String(text)}.000+01:00` : text);
    return { date: { start: at(start), end: end === undefined ? null : at(end), time_zone: null } };
  }
  if (type === "select" && value !== null && /,/.test(String((value as Json).name))) refuse(`${where} has a comma`);
  if (type === "url" && value === "") refuse(`${where} is empty`);
  if (type === "select" && value !== null && String((value as Json).name).length > 100) refuse(`${where} is too long`);
  if (type === "files")
    return {
      files: (value as Json[]).map((file) => {
        only(file, ["type", "file_upload", "name"], where);
        const id = String((file.file_upload as Json).id);
        if (!uploaded(id)) refuse(`${where}: no such upload`);
        return { type: "file", name: file.name, file: { url: `https://files.example.org/${id}` } };
      }),
    };
  return { [type]: value };
};
/** What a property holds before anything is written to it. */
export const empty: Record<string, Json> = {
  title: { title: [] },
  rich_text: { rich_text: [] },
  date: { date: null },
  select: { select: null },
  checkbox: { checkbox: false },
  url: { url: null },
  files: { files: [] },
};
