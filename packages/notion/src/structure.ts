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
      description: prop === "key" ? note + words.settingUp : note,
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

/** The key's column: its note says whose database it is, and whether its views are made. */
function keyOf(source: Json, name: SourceName, words: NotionWords): { id: string; ready: boolean } | null {
  const note = words.notes[name].key;
  for (const column of propertiesOf(source).values()) {
    const { id, description } = column;
    if (note !== undefined && holds("key", column) && (description === note || description === note + words.settingUp))
      return { id, ready: description === note };
  }
  return null;
}

function refOf(database: Json, source: Json, name: SourceName, words: NotionWords): SourceRef {
  const properties = propertiesOf(source);
  const notes = words.notes[name];
  const known = new Set(Object.values(notes));
  // Notion's own id, whatever the title's column is called.
  const props: SourceRef["props"] = { title: "title" };
  for (const prop of PROPS[name] as readonly PropName[]) {
    if (prop === "title" || prop === "key") continue;
    // By its note under any name; by its name only where the student emptied the note.
    const noted = [...properties.values()].find(
      ({ description }) => description !== null && description === notes[prop],
    );
    const called = properties.get(wordOf(words, name, prop));
    const id =
      noted?.id ?? (called && holds(prop, called) && !known.has(called.description ?? "") ? called.id : undefined);
    if (id !== undefined) props[prop] = id;
  }
  const key = keyOf(source, name, words);
  if (key !== null) props.key = key.id;
  const url = typeof database.url === "string" ? database.url : "";
  return { database: idOf(database), source: idOf(source), url, props, ready: key?.ready === true };
}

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
  return refOf(database, source, name, words);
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
      if (keyOf(source, name, words) === null) continue;
      const database = await client.find(`databases/${id}`);
      if (database !== null && database.in_trash !== true) return refOf(database, source, name, words);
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
  // Said in Notion too: another device that finds the database finishes one without this, and leaves a finished one alone.
  if (ref.props.key !== undefined)
    await client.send("PATCH", `data_sources/${ref.source}`, {
      properties: { [ref.props.key]: { ...TYPES.key, description: words.notes[name].key } },
    });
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
