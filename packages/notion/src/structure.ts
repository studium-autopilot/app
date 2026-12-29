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
      prop === "kind"
        ? { select: { options: ENTRY_KINDS.map((kind) => words.kinds[kind]) } }
        : prop === "key"
          ? { ...TYPES.key, description: words.keyNotes[name] }
          : TYPES[prop];
  return schema;
}

/** A data source's properties by name, as Notion has them now. */
function propertiesOf(source: Json): Map<string, { id: string; description: string | null }> {
  const found = new Map<string, { id: string; description: string | null }>();
  if (isJson(source.properties))
    for (const [name, property] of Object.entries(source.properties))
      if (isJson(property) && typeof property.id === "string")
        found.set(name, {
          id: property.id,
          description: typeof property.description === "string" ? property.description : null,
        });
  return found;
}

function refOf(database: Json, source: Json, name: SourceName, words: NotionWords, ready: boolean): SourceRef {
  const properties = propertiesOf(source);
  const props: SourceRef["props"] = {};
  for (const prop of PROPS[name] as readonly PropName[]) {
    const id = properties.get(wordOf(words, name, prop))?.id;
    if (id !== undefined) props[prop] = id;
  }
  // These two are known under any name: the title is Notion's own, the key carries its note.
  props.title = "title";
  const key = [...properties.values()].find(({ description }) => description === words.keyNotes[name])?.id;
  if (key !== undefined) props.key = key;
  const url = typeof database.url === "string" ? database.url : "";
  return { database: idOf(database), source: idOf(source), url, props, ready };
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
  return refOf(database, source, name, words, false);
}

/** A workspace with more databases than this is asked no further: 1000. */
const MAX_PAGES = 10;

/**
 * The part's database the app made before, known by the note on its key alone, wherever the student has put it and whatever they
 * call it. Never searched by name: Notion's search also returns what only sounds alike.
 */
async function findExisting(client: NotionClient, name: SourceName, words: NotionWords): Promise<SourceRef | null> {
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const answer: Json = await client.send("POST", "search", {
      filter: { property: "object", value: "data_source" },
      sort: { timestamp: "last_edited_time", direction: "descending" },
      page_size: 100,
      ...(cursor === null ? {} : { start_cursor: cursor }),
    });
    for (const source of Array.isArray(answer.results) ? answer.results.filter(isJson) : []) {
      const id = isJson(source.parent) ? source.parent.database_id : undefined;
      if (source.in_trash === true || typeof id !== "string") continue;
      if (![...propertiesOf(source).values()].some(({ description }) => description === words.keyNotes[name])) continue;
      const database = await client.find(`databases/${id}`);
      if (database !== null && database.in_trash !== true) return refOf(database, source, name, words, true);
    }
    if (answer.has_more !== true || typeof answer.next_cursor !== "string") return null;
    cursor = answer.next_cursor;
  }
  return null;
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

/** Each property's name now, by what it means; one the student deleted is absent, and the sync goes on without it. */
export type PropNames = Partial<Record<PropName, string>>;

/** The database as it is now; null when the student deleted it, or the column the rows are known by. */
export async function currentNames(client: NotionClient, ref: SourceRef): Promise<PropNames | null> {
  const database = await client.find(`databases/${ref.database}`);
  if (database === null || database.in_trash === true) return null;
  const source = await client.find(`data_sources/${ref.source}`);
  if (source === null || source.in_trash === true) return null;
  const byId = new Map([...propertiesOf(source)].map(([word, { id }]) => [id, word]));
  const names: PropNames = {};
  for (const [prop, id] of Object.entries(ref.props) as [PropName, string][]) {
    const word = byId.get(id);
    if (word !== undefined) names[prop] = word;
  }
  return names.key === undefined || names.title === undefined ? null : names;
}
