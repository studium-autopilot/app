/** What the stand-in Notion holds, and its property values: checked as strictly as the real one does, and kept in the shape it answers with. */
export type Json = Record<string, unknown>;

export interface FakePage {
  id: string;
  parent: Json;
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

/** `uploaded`: whether a file is there; `refused`: writes whose title holds this are refused. */
export function fakePages(newId: () => string, uploaded: (file: string) => boolean, refused: () => string | null) {
  const pages = new Map<string, FakePage>();
  const setProperties = (page: FakePage, source: FakeSource, sent: Json) => {
    const next = { ...page.properties };
    for (const [name, value] of Object.entries(sent)) {
      const property = source.properties[name];
      if (!property) return refuse(`${name} is not a property that exists`);
      next[name] = { id: property.id, type: property.type, ...stored(property.type, value as Json, name, uploaded) };
    }
    const word = refused();
    const title = plainText(Object.values(next).find((p) => p.type === "title"));
    if (word !== null && title.includes(word)) refuse("refused for the test");
    page.properties = next;
  };
  const addPage = (parent: Json, sent: Json, source: FakeSource, by: Json, blocks: Json[] = []): FakePage => {
    const id = newId();
    const page: FakePage = {
      id,
      parent,
      created_by: by,
      in_trash: false,
      properties: {},
      blocks,
      url: `https://app.notion.com/p/${id.replace(/-/g, "")}`,
    };
    for (const [name, { id: property, type }] of Object.entries(source.properties))
      page.properties[name] = { id: property, type, ...empty[type] };
    setProperties(page, source, sent);
    pages.set(id, page);
    return page;
  };
  const addProperties = (source: FakeSource, sent: Json) => {
    for (const [name, raw] of Object.entries(sent)) {
      const config = raw as Json;
      const type = TYPES.find((known) => known in config) ?? refuse(`${name} has no type`);
      only(config, [type, "type", "description"], name);
      source.properties[name] = {
        id: type === "title" ? "title" : `p${newId().slice(-6)}`,
        type,
        description: typeof config.description === "string" ? config.description : null,
      };
    }
  };
  return {
    pages,
    setProperties,
    addPage,
    addProperties,
  };
}

/** What a view may name, as Notion checks it. */
export function fakeViews(newId: () => string, sources: ReadonlyMap<string, FakeSource>) {
  const views: FakeView[] = [];
  return {
    views,
    list: (database: string | null): Json => ({
      results: views.filter((view) => view.database === database).map((view) => ({ object: "view", id: view.id })),
    }),
    get: (id: string): Json | null => {
      const view = views.find((one) => one.id === id);
      return view ? { object: "view", id, name: view.body.name } : null;
    },
    /** Makes a view, or changes the one with this id. */
    write(id: string, sent: Json): Json | null {
      only(
        sent,
        ["database_id", "data_source_id", "name", "type", "position", "filter", "sorts", "configuration"],
        "view",
      );
      const known = views.find((view) => view.id === id);
      const source = [...sources.values()].find((s) => s.database === (known?.database ?? sent.database_id));
      if (!source) return null;
      const has = (key: unknown) =>
        Object.entries(source.properties).some(([name, property]) => name === key || property.id === key);
      const { configuration, sorts } = sent as { configuration?: Json; sorts?: Json[] };
      for (const { property_id } of (configuration?.properties ?? []) as Json[])
        if (!has(property_id)) refuse(`view: ${String(property_id)} is unknown`);
      const group = configuration?.group_by as Json | undefined;
      if (group && !has(group.property_id)) refuse("view: Group-by property not found");
      if (configuration?.type === "calendar" && !has(configuration.date_property_id)) refuse("view: no date");
      for (const sort of sorts ?? []) if (!has(sort.property)) refuse(`view: ${String(sort.property)} is unknown`);
      if (known) {
        Object.assign(known.body, sent);
        return { object: "view", id };
      }
      const view = { id: newId(), database: source.database, body: sent };
      if ((sent.position as Json | undefined)?.type === "start") views.unshift(view);
      else views.push(view);
      return { object: "view", id: view.id };
    },
  };
}
