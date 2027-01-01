/**
 * A part's database in the student's Notion: private and on its own, so the student can move it into any page of theirs, link
 * views of it and add columns. The app makes it and its views once and never touches the views again. One the app made before
 * (another device's, or this one's before it was disconnected) is taken over instead of making a second.
 */
import { isJson, NotionStop, type Json, type NotionClient } from "./client";
import { ENTRY_KINDS, PROPS, type NotionWords, type PropName, type SourceName } from "./model";
import type { SourceRef } from "./state";
import { makeViews } from "./views";

const idOf = (object: Json): string => {
  if (typeof object.id !== "string") throw new NotionStop("refused", "no_id");
  return object.id;
};

const TYPES: Record<PropName, Json> = {
  title: { title: {} },
  when: { date: {} },
  kind: { select: {} },
  module: { select: {} },
  place: { rich_text: {} },
  hint: { rich_text: {} },
  done: { checkbox: {} },
  link: { url: {} },
  key: { rich_text: {} },
  folder: { rich_text: {} },
  file: { files: {} },
  changed: { date: {} },
};

export const wordOf = (words: NotionWords, name: SourceName, prop: PropName): string => words.props[name][prop] ?? prop;

function schemaOf(name: SourceName, words: NotionWords): Json {
  const schema: Json = {};
  for (const prop of PROPS[name] as readonly PropName[])
    schema[wordOf(words, name, prop)] =
      prop === "kind" ? { select: { options: ENTRY_KINDS.map((kind) => words.kinds[kind]) } } : { ...TYPES[prop] };
  for (const [prop, note] of Object.entries(words.notes[name]) as [PropName, string][])
    Object.assign(schema[wordOf(words, name, prop)] as Json, {
      description: note,
    });
  return schema;
}

interface Column {
  id: string;
  type: unknown;
  description: string | null;
}
/** Whether a column still holds what the app puts there: Notion keeps its id and its note when the student gives it another type. */
const holds = (prop: PropName, { type }: Column): boolean => typeof type === "string" && type in TYPES[prop];

/** A data source's properties by name, as Notion has them now. */
function propertiesOf(source: Json): Map<string, Column> {
  const found = new Map<string, Column>();
  if (isJson(source.properties))
    for (const [name, property] of Object.entries(source.properties))
      if (isJson(property) && typeof property.id === "string")
        found.set(name, {
          id: property.id,
          type: property.type,
          description: typeof property.description === "string" ? property.description : null,
        });
  return found;
}

/** The columns the app made, known by their notes whatever the student calls them; the title by Notion's own id. */
function columnsOf(source: Json, name: SourceName, words: NotionWords): SourceRef["props"] {
  const columns = [...propertiesOf(source).values()];
  const props: SourceRef["props"] = { title: "title" };
  for (const [prop, note] of Object.entries(words.notes[name]) as [PropName, string][]) {
    const column = columns.find((one) => one.description === note && holds(prop, one));
    if (column) props[prop] = column.id;
  }
  return props;
}

const refOf = (database: Json, source: Json, props: SourceRef["props"], ready: boolean): SourceRef => ({
  database: idOf(database),
  source: idOf(source),
  url: typeof database.url === "string" ? database.url : "",
  props,
  ready,
});

const text = (content: string) => [{ type: "text", text: { content } }];

async function makeSource(client: NotionClient, name: SourceName, words: NotionWords): Promise<SourceRef> {
  const database = await client.send("POST", "databases", {
    parent: { type: "workspace", workspace: true },
    title: text(words.sources[name].title),
    icon: { type: "emoji", emoji: words.sources[name].icon },
    initial_data_source: { properties: schemaOf(name, words) },
  });
  const first: unknown = Array.isArray(database.data_sources) ? database.data_sources[0] : undefined;
  if (!isJson(first)) throw new NotionStop("refused", "no_data_source");
  const source = await client.find(`data_sources/${idOf(first)}`);
  if (source === null) throw new NotionStop("later");
  return refOf(database, source, columnsOf(source, name, words), false);
}

/**
 * The part's database the app made before, known by the note on its key alone, wherever the student has put it and whatever they
 * call it. Never searched by name: Notion's search also returns what only sounds alike. Null only after the last page of the
 * search: one that ends before could make a second database.
 */
async function findExisting(client: NotionClient, name: SourceName, words: NotionWords): Promise<SourceRef | null> {
  let cursor: string | null = null;
  for (;;) {
    const answer: Json = await client.send("POST", "search", {
      filter: { property: "object", value: "data_source" },
      sort: { timestamp: "last_edited_time", direction: "descending" },
      page_size: 100,
      ...(cursor === null ? {} : { start_cursor: cursor }),
    });
    for (const source of Array.isArray(answer.results) ? answer.results.filter(isJson) : []) {
      const id = isJson(source.parent) ? source.parent.database_id : undefined;
      if (source.in_trash === true || typeof id !== "string") continue;
      const columns = columnsOf(source, name, words);
      if (columns.key === undefined) continue;
      const database = await client.find(`databases/${id}`);
      if (database !== null && database.in_trash !== true) return refOf(database, source, columns, true);
    }
    if (answer.has_more !== true) return null;
    if (typeof answer.next_cursor !== "string" || answer.next_cursor === cursor)
      throw new NotionStop("later", "search");
    cursor = answer.next_cursor;
  }
}

/** The part's database, made or finished where needed; `keep` stores each step, so a setup cut off goes on where it stopped. */
export async function ensureSource(
  client: NotionClient,
  stored: SourceRef | undefined,
  name: SourceName,
  words: NotionWords,
  keep: (ref: SourceRef) => Promise<void>,
): Promise<SourceRef> {
  const ref = stored ?? (await findExisting(client, name, words)) ?? (await makeSource(client, name, words));
  if (ref !== stored) await keep(ref);
  if (ref.ready) return ref;
  await makeViews(client, ref, name, words);
  const ready = { ...ref, ready: true };
  await keep(ready);
  return ready;
}

/** Each property's name now, by what it means; one the student deleted or gave another type is absent, and the sync goes on without it. */
export type PropNames = Partial<Record<PropName, string>>;

/** The database as it is now; null when the student deleted it, or the column the rows are known by. */
export async function currentNames(client: NotionClient, ref: SourceRef): Promise<PropNames | null> {
  const database = await client.find(`databases/${ref.database}`);
  if (database === null || database.in_trash === true) return null;
  const source = await client.find(`data_sources/${ref.source}`);
  if (source === null || source.in_trash === true) return null;
  const byId = new Map([...propertiesOf(source)].map(([word, column]) => [column.id, { word, column }]));
  const names: PropNames = {};
  for (const [prop, id] of Object.entries(ref.props) as [PropName, string][]) {
    const found = byId.get(id);
    if (found && holds(prop, found.column)) names[prop] = found.word;
  }
  return names.key === undefined || names.title === undefined ? null : names;
}
