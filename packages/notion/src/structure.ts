/**
 * The page and its three databases in the student's Notion: made once, in the order they stand on the page (calendar, tasks,
 * modules), each step kept as soon as it is done, so a setup that was cut off goes on where it stopped. A page the app made
 * before (another device's, or this one's before it was disconnected) is taken over instead of making a second.
 */
import { isJson, NotionStop, type Json, type NotionClient } from "./client";
import { ENTRY_KINDS, PROPS, SOURCES, type NotionWords, type PropName, type SourceName } from "./model";
import type { SourceRef, Structure } from "./state";

const title = (content: string) => [{ type: "text", text: { content } }];
const idOf = (object: Json): string => {
  if (typeof object.id !== "string") throw new NotionStop("refused", "no_id");
  return object.id;
};

const TYPES: Record<PropName, Json> = {
  title: { title: {} },
  when: { date: {} },
  kind: { select: {} },
  module: {},
  place: { rich_text: {} },
  hint: { rich_text: {} },
  done: { checkbox: {} },
  link: { url: {} },
  key: { rich_text: {} },
  code: { rich_text: {} },
  semester: { select: {} },
  ects: { number: { format: "number" } },
  status: { select: {} },
};

const wordOf = (words: NotionWords, name: SourceName, prop: PropName): string => words.props[name][prop] ?? prop;

/** A database's schema without its relation to the modules, which are made last (`relate`). */
function schemaOf(name: SourceName, words: NotionWords): Json {
  const schema: Json = {};
  for (const prop of PROPS[name] as readonly PropName[]) {
    if (prop === "module") continue;
    schema[wordOf(words, name, prop)] =
      prop === "kind"
        ? { select: { options: ENTRY_KINDS.map((kind) => words.kinds[kind]) } }
        : prop === "key"
          ? { ...TYPES.key, description: words.keyNote }
          : TYPES[prop];
  }
  return schema;
}

/** A data source's properties by name, as Notion has them now. */
export function propertiesOf(source: Json): Map<string, { id: string; description: string | null }> {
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

function refOf(database: string, source: Json, name: SourceName, words: NotionWords): SourceRef {
  const properties = propertiesOf(source);
  const props: SourceRef["props"] = {};
  for (const prop of PROPS[name] as readonly PropName[]) {
    const id = properties.get(wordOf(words, name, prop))?.id;
    if (id !== undefined) props[prop] = id;
  }
  return { database, source: idOf(source), props };
}

async function sourceAt(client: NotionClient, id: string): Promise<Json> {
  const source = await client.find(`data_sources/${id}`);
  if (source === null || source.in_trash === true) throw new NotionStop("gone");
  return source;
}

async function makeSource(
  client: NotionClient,
  page: string,
  name: SourceName,
  words: NotionWords,
): Promise<SourceRef> {
  const database = await client.send("POST", "databases", {
    parent: { type: "page_id", page_id: page },
    title: title(words.sources[name].title),
    icon: { type: "emoji", emoji: words.sources[name].icon },
    // The calendar and the tasks stand open on the page; the modules are a page of their own behind it.
    is_inline: name !== "modules",
    initial_data_source: { properties: schemaOf(name, words) },
  });
  const first: unknown = Array.isArray(database.data_sources) ? database.data_sources[0] : undefined;
  if (!isJson(first)) throw new NotionStop("refused", "no_data_source");
  return refOf(idOf(database), await sourceAt(client, idOf(first)), name, words);
}

/** The relation from the calendar or the tasks to the modules, which also lists them on each module's page. */
async function relate(
  client: NotionClient,
  ref: SourceRef,
  modules: SourceRef,
  name: "entries" | "tasks",
  words: NotionWords,
): Promise<SourceRef> {
  await client.send("PATCH", `data_sources/${ref.source}`, {
    properties: {
      [wordOf(words, name, "module")]: {
        relation: {
          data_source_id: modules.source,
          type: "dual_property",
          dual_property: { synced_property_name: words.backlinks[name] },
        },
      },
    },
  });
  return refOf(ref.database, await sourceAt(client, ref.source), name, words);
}

/** The views: the student opens a calendar and a list of what is open, not a bare table with the app's key in it. */
async function makeViews(
  client: NotionClient,
  sources: Record<SourceName, SourceRef>,
  words: NotionWords,
): Promise<void> {
  const shown = (name: SourceName, props: readonly PropName[]) =>
    (PROPS[name] as readonly PropName[]).map((prop) => ({
      property_id: prop === "title" ? "title" : (sources[name].props[prop] ?? wordOf(words, name, prop)),
      visible: props.includes(prop),
    }));
  const existing = async (name: SourceName) => {
    const list = await client.find(`views?database_id=${sources[name].database}`);
    const results: unknown[] = Array.isArray(list?.results) ? list.results : [];
    return results.filter(isJson).map(idOf);
  };
  const add = (name: SourceName, view: Json) =>
    client.send("POST", "views", {
      database_id: sources[name].database,
      data_source_id: sources[name].source,
      ...view,
    });
  /** The table Notion makes by itself becomes the view of everything. */
  const nameDefault = async (name: SourceName, view: string, props: readonly PropName[], sorts?: Json[]) => {
    const views = await existing(name);
    const last = views.at(-1);
    if (last !== undefined)
      await client.send("PATCH", `views/${last}`, {
        name: view,
        ...(sorts ? { sorts } : {}),
        configuration: { type: "table", properties: shown(name, props) },
      });
    return views.length;
  };
  const when = (name: "entries" | "tasks") => wordOf(words, name, "when");

  if (
    (await nameDefault(
      "entries",
      words.views.all,
      ["title", "when", "kind", "module", "place", "hint", "done"],
      [{ property: when("entries"), direction: "ascending" }],
    )) === 1
  ) {
    const calendar = (range: "month" | "week") => ({
      type: "calendar",
      date_property_id: sources.entries.props.when ?? when("entries"),
      view_range: range,
      properties: shown("entries", ["title", "place", "hint"]),
    });
    // Each goes first, so the month ends up as the view that opens and a setup cut off here still finds the table last.
    await add("entries", {
      name: words.views.upcoming,
      type: "table",
      position: { type: "start" },
      filter: {
        and: [
          { property: when("entries"), date: { next_year: {} } },
          { property: wordOf(words, "entries", "done"), checkbox: { equals: false } },
          {
            or: (["exam", "deadline", "registration"] as const).map((kind) => ({
              property: wordOf(words, "entries", "kind"),
              select: { equals: words.kinds[kind].name },
            })),
          },
        ],
      },
      sorts: [{ property: when("entries"), direction: "ascending" }],
      configuration: { type: "table", properties: shown("entries", ["title", "when", "kind", "module", "done"]) },
    });
    await add("entries", {
      name: words.views.week,
      type: "calendar",
      position: { type: "start" },
      configuration: calendar("week"),
    });
    await add("entries", {
      name: words.views.month,
      type: "calendar",
      position: { type: "start" },
      configuration: calendar("month"),
    });
  }
  if ((await nameDefault("tasks", words.views.allTasks, ["title", "done", "when", "module"])) === 1)
    await add("tasks", {
      name: words.views.open,
      type: "table",
      position: { type: "start" },
      filter: { property: wordOf(words, "tasks", "done"), checkbox: { equals: false } },
      sorts: [{ property: when("tasks"), direction: "ascending" }],
      configuration: { type: "table", properties: shown("tasks", ["title", "done", "when", "module"]) },
    });
  await nameDefault("modules", words.views.modules, ["title", "code", "semester", "ects", "status"]);
}

/** The three databases of a page the app made before, found by the note on their key; null when there is none whole. */
async function findExisting(client: NotionClient, words: NotionWords): Promise<Structure | null> {
  const pages = new Map<string, Partial<Record<SourceName, SourceRef>>>();
  for (const name of SOURCES) {
    const answer = await client.send("POST", "search", {
      query: words.sources[name].title,
      filter: { property: "object", value: "data_source" },
      page_size: 50,
    });
    for (const source of Array.isArray(answer.results) ? answer.results.filter(isJson) : []) {
      if (source.in_trash === true || typeof source.id !== "string") continue;
      const database = isJson(source.parent) ? source.parent.database_id : undefined;
      const page = isJson(source.database_parent) ? source.database_parent.page_id : undefined;
      if (typeof database !== "string" || typeof page !== "string") continue;
      const full = isJson(source.properties) ? source : await sourceAt(client, source.id);
      if (propertiesOf(full).get(wordOf(words, name, "key"))?.description !== words.keyNote) continue;
      const ref = refOf(database, full, name, words);
      if ((PROPS[name] as readonly PropName[]).some((prop) => ref.props[prop] === undefined)) continue;
      pages.set(page, { [name]: ref, ...pages.get(page) });
    }
  }
  for (const [id, sources] of pages) {
    if (SOURCES.some((name) => sources[name] === undefined)) continue;
    const page = await client.find(`pages/${id}`);
    if (page !== null && page.in_trash !== true)
      return { page: { id, url: typeof page.url === "string" ? page.url : "" }, sources, ready: true };
  }
  return null;
}

/** The structure whole, made or finished where needed; `keep` stores each step. */
export async function ensureStructure(
  client: NotionClient,
  stored: Structure | null,
  words: NotionWords,
  keep: (structure: Structure) => Promise<void>,
): Promise<Structure> {
  let structure = stored ?? (await findExisting(client, words));
  if (structure === null) {
    const page = await client.send("POST", "pages", {
      parent: { type: "workspace", workspace: true },
      icon: { type: "emoji", emoji: words.page.icon },
      properties: { title: { title: title(words.page.title) } },
      children: [{ object: "block", type: "paragraph", paragraph: { rich_text: title(words.page.intro) } }],
    });
    structure = {
      page: { id: idOf(page), url: typeof page.url === "string" ? page.url : "" },
      sources: {},
      ready: false,
    };
  }
  await keep(structure);
  if (structure.ready) return structure;
  const { page } = structure;
  const step = async (sources: Structure["sources"], ready = false) => {
    structure = { page, sources, ready };
    await keep(structure);
  };
  for (const name of SOURCES)
    if (structure.sources[name] === undefined)
      await step({ ...structure.sources, [name]: await makeSource(client, page.id, name, words) });
  const modules = structure.sources.modules as SourceRef;
  for (const name of ["entries", "tasks"] as const) {
    const ref = structure.sources[name] as SourceRef;
    if (ref.props.module === undefined)
      await step({ ...structure.sources, [name]: await relate(client, ref, modules, name, words) });
  }
  await makeViews(client, structure.sources as Record<SourceName, SourceRef>, words);
  await step(structure.sources, true);
  return structure;
}

/** Each property's name now, by what it means; one the student deleted is absent, and the sync goes on without it. */
export type PropNames = Partial<Record<PropName, string>>;

/** The databases as they are now. The page or a database in the trash, or a deleted key, ends the sync: `gone`. */
export async function currentNames(client: NotionClient, structure: Structure): Promise<Record<SourceName, PropNames>> {
  const page = await client.find(`pages/${structure.page.id}`);
  if (page === null || page.in_trash === true) throw new NotionStop("gone");
  const names: Partial<Record<SourceName, PropNames>> = {};
  for (const name of SOURCES) {
    const ref = structure.sources[name];
    if (ref === undefined) throw new NotionStop("gone");
    const byId = new Map([...propertiesOf(await sourceAt(client, ref.source))].map(([word, { id }]) => [id, word]));
    const current: PropNames = {};
    for (const [prop, id] of Object.entries(ref.props) as [PropName, string][]) {
      const word = byId.get(id);
      if (word !== undefined) current[prop] = word;
    }
    if (current.key === undefined || current.title === undefined) throw new NotionStop("gone");
    names[name] = current;
  }
  return names as Record<SourceName, PropNames>;
}
