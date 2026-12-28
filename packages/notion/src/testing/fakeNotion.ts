/**
 * A stand-in for Notion's API in memory, for the tests and the web harness: as strict as the real one about what the sync sends
 * (known fields only, values of the property's type, a parent that exists), so a request Notion would refuse fails here too.
 * `state` sets how it behaves; the helpers do what a student does in Notion.
 */
import { addDays, type IsoDate } from "@studium-autopilot/core";
import type { NotionHttp, NotionRequest } from "../client";
import {
  empty,
  only,
  plainText,
  Refused,
  refuse,
  stored,
  TYPES,
  type FakePage,
  type FakeProperty,
  type FakeSource,
  type FakeView,
  type Json,
} from "./fakeValues";

export { plainText, type FakePage } from "./fakeValues";

type Answer = { status: number; body: unknown; retryAfter: number | null };

export type FakeNotionState = "up" | "offline" | "login" | "limited" | "blocked";

export interface FakeNotion {
  http: NotionHttp;
  state: FakeNotionState;
  /** Every request that got an answer, as method and path. */
  readonly requests: string[];
  readonly pages: Map<string, FakePage>;
  readonly sources: Map<string, FakeSource>;
  readonly views: FakeView[];
  /** Refuses writes whose title holds this. */
  refuse: string | null;
  /** The pages of the database titled `title`, not deleted. */
  rows(title: string): FakePage[];
  row(title: string, name: string): FakePage;
  edit(page: FakePage, properties: Record<string, Json>): void;
  write(title: string, properties: Record<string, Json>): FakePage;
  duplicate(page: FakePage): FakePage;
  rename(title: string, from: string, to: string): void;
  dropProperty(title: string, name: string): void;
  /** Later pages are made this many minutes later. */
  wait(minutes: number): void;
}

/** `perPage`: how many rows one answer to a query holds. */
export function createFakeNotion(perPage = 100): FakeNotion {
  let count = 0;
  /** Minutes since the first page could be made. */
  let clock = 0;
  const createdAt = () => {
    const two = (n: number) => String(n).padStart(2, "0");
    const day = addDays("2026-11-11" as IsoDate, Math.floor(clock / 1440));
    return `${day}T${two(Math.floor(clock / 60) % 24)}:${two(clock % 60)}:00.000Z`;
  };
  const newId = () => `00000000-0000-4000-8000-${String(++count).padStart(12, "0")}`;
  const pages = new Map<string, FakePage>();
  const sources = new Map<string, FakeSource>();
  const databases = new Map<string, { id: string; page: string; source: string }>();
  const views: FakeView[] = [];
  const requests: string[] = [];

  const setProperties = (page: FakePage, source: FakeSource, sent: Json) => {
    for (const [name, value] of Object.entries(sent)) {
      const property = source.properties[name];
      if (!property) return refuse(`${name} is not a property that exists`);
      page.properties[name] = {
        id: property.id,
        type: property.type,
        ...stored(property.type, value as Json, name, (id) => pages.has(id)),
      };
    }
    if (
      api.refuse !== null &&
      plainText(Object.values(page.properties).find((p) => p.type === "title")).includes(api.refuse)
    )
      refuse("refused for the test");
  };
  const addPage = (parent: Json, sent: Json, source: FakeSource | null, blocks: Json[] = []): FakePage => {
    const id = newId();
    const page: FakePage = {
      id,
      parent,
      created_time: createdAt(),
      in_trash: false,
      properties: {},
      blocks,
      url: `https://app.notion.com/p/${id.replace(/-/g, "")}`,
    };
    if (source) {
      for (const [name, { id: property, type }] of Object.entries(source.properties))
        page.properties[name] = { id: property, type, ...empty[type] };
      setProperties(page, source, sent);
    }
    pages.set(id, page);
    return page;
  };
  const addProperties = (source: FakeSource, sent: Json) => {
    for (const [name, raw] of Object.entries(sent)) {
      const config = raw as Json;
      const type = TYPES.find((known) => known in config) ?? refuse(`${name} has no type`);
      only(config, [type, "type", "description"], name);
      if (type === "relation") {
        const relation = config.relation as Json;
        const target = sources.get(String(relation.data_source_id)) ?? refuse(`${name} points nowhere`);
        const back = String(((relation.dual_property ?? {}) as Json).synced_property_name);
        target.properties[back] = { id: `p${++count}`, type: "relation", description: null };
      }
      source.properties[name] = {
        id: type === "title" ? "title" : `p${++count}`,
        type,
        description: typeof config.description === "string" ? config.description : null,
      };
    }
  };
  const sourceObject = (source: FakeSource): Json => ({
    object: "data_source",
    id: source.id,
    in_trash: source.in_trash,
    parent: { type: "database_id", database_id: source.database },
    database_parent: { type: "page_id", page_id: databases.get(source.database)?.page },
    properties: Object.fromEntries(Object.entries(source.properties).map(([name, p]) => [name, { ...p, name }])),
  });
  const pageObject = (page: FakePage): Json => ({ object: "page", ...page, blocks: undefined });

  function answer({ method, path, body }: NotionRequest): Json | null {
    const [route = "", query = ""] = path.split("?");
    const [kind = "", id = "", rest = ""] = route.split("/");
    const sent = (body ?? {}) as Json;
    if (method === "GET") {
      if (kind === "pages") return pages.has(id) ? pageObject(pages.get(id) as FakePage) : null;
      if (kind === "data_sources") return sources.has(id) ? sourceObject(sources.get(id) as FakeSource) : null;
      if (kind === "blocks" && rest === "children")
        return pages.has(id) ? { results: (pages.get(id) as FakePage).blocks.slice(0, 1) } : null;
      if (kind === "views") {
        const database = new URLSearchParams(query).get("database_id");
        return {
          results: views.filter((view) => view.database === database).map((view) => ({ object: "view", id: view.id })),
        };
      }
    }
    if (method === "POST" && kind === "search")
      return {
        results: [...sources.values()]
          .filter((source) => source.title === sent.query && !source.in_trash)
          .map(sourceObject),
      };
    if (method === "POST" && kind === "data_sources" && rest === "query") {
      const source = sources.get(id);
      if (!source) return null;
      only(sent, ["page_size", "sorts", "start_cursor", "filter"], "query");
      const wanted = new URLSearchParams(query).getAll("filter_properties");
      for (const name of wanted) if (!source.properties[name]) refuse(`${name} is unknown`);
      const all = [...pages.values()].filter((page) => page.parent.data_source_id === id && !page.in_trash);
      const from = Number(sent.start_cursor ?? 0);
      return {
        results: all.slice(from, from + perPage).map((page) => ({
          ...pageObject(page),
          properties: Object.fromEntries(Object.entries(page.properties).filter(([name]) => wanted.includes(name))),
        })),
        has_more: from + perPage < all.length,
        next_cursor: from + perPage < all.length ? String(from + perPage) : null,
      };
    }
    if (method === "POST" && kind === "pages") {
      only(sent, ["parent", "properties", "icon", "children", "notifications"], "page");
      const parent = sent.parent as Json;
      if (parent.type === "workspace") {
        const page = addPage(parent, {}, null, sent.children as Json[]);
        page.properties.title = {
          id: "title",
          type: "title",
          ...stored("title", (sent.properties as Json).title as Json, "title", () => false),
        };
        return pageObject(page);
      }
      const source = sources.get(String(parent.data_source_id));
      return source ? pageObject(addPage(parent, sent.properties as Json, source)) : null;
    }
    if (method === "PATCH" && kind === "pages") {
      only(sent, ["properties", "in_trash", "notifications"], "page");
      const page = pages.get(id);
      if (!page) return null;
      if (page.in_trash) return refuse("the page is in the trash");
      if (sent.in_trash === true) page.in_trash = true;
      const source = sources.get(String(page.parent.data_source_id));
      if (source && sent.properties) setProperties(page, source, sent.properties as Json);
      return pageObject(page);
    }
    if (method === "POST" && kind === "databases") {
      only(sent, ["parent", "title", "icon", "is_inline", "initial_data_source"], "database");
      const page = String((sent.parent as Json).page_id);
      if (!pages.has(page)) return null;
      const title = String((((sent.title as Json[])[0] as Json).text as Json).content);
      const database = { id: newId(), page, source: newId() };
      databases.set(database.id, database);
      const source: FakeSource = { id: database.source, database: database.id, title, in_trash: false, properties: {} };
      sources.set(source.id, source);
      addProperties(source, (sent.initial_data_source as Json).properties as Json);
      views.push({ id: newId(), database: database.id, body: { type: "table", name: "Default view" } });
      return { object: "database", id: database.id, data_sources: [{ id: source.id, name: title }] };
    }
    if (method === "PATCH" && kind === "data_sources") {
      const source = sources.get(id);
      if (!source) return null;
      only(sent, ["properties"], "data source");
      addProperties(source, sent.properties as Json);
      return sourceObject(source);
    }
    if (kind === "views") {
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
    }
    return refuse(`${method} ${path} is not Notion's`);
  }

  const sourceBy = (title: string) =>
    [...sources.values()].find((source) => source.title === title) ?? refuse(`no database ${title}`);
  const api: FakeNotion = {
    state: "up",
    requests,
    pages,
    sources,
    views,
    refuse: null,
    async http(request): Promise<Answer | null> {
      if (api.state === "offline") return null;
      requests.push(`${request.method} ${request.path.split("?")[0] ?? ""}`);
      const error = (status: number, code: string, retryAfter: number | null = null) => ({
        status,
        body: { object: "error", status, code },
        retryAfter,
      });
      if (api.state === "login") return error(401, "unauthorized");
      if (api.state === "blocked" && request.method === "POST" && request.path === "pages")
        return error(403, "restricted_resource");
      if (api.state === "limited") {
        api.state = "up";
        return error(429, "rate_limited", 2);
      }
      try {
        // As over the network: what isn't JSON is lost.
        const body = answer({ ...request, body: JSON.parse(JSON.stringify(request.body ?? {})) as unknown });
        if (body === null) return error(404, "object_not_found");
        return { status: 200, body: JSON.parse(JSON.stringify(body)) as unknown, retryAfter: null };
      } catch (thrown) {
        if (thrown instanceof Refused) return error(400, "validation_error");
        throw thrown;
      }
    },
    rows: (title) => {
      const { id } = sourceBy(title);
      return [...pages.values()].filter((page) => page.parent.data_source_id === id && !page.in_trash);
    },
    row: (title, name) =>
      api
        .rows(title)
        .find((page) => plainText(Object.values(page.properties).find((p) => p.type === "title")) === name) ??
      refuse(`no row ${name}`),
    edit: (page, properties) =>
      setProperties(page, sources.get(String(page.parent.data_source_id)) as FakeSource, properties),
    write: (title, properties) => {
      const source = sourceBy(title);
      return addPage({ type: "data_source_id", data_source_id: source.id }, properties, source);
    },
    duplicate: (page) => {
      const copy: FakePage = {
        ...structuredClone(page),
        id: newId(),
        created_time: createdAt(),
      };
      pages.set(copy.id, copy);
      return copy;
    },
    rename: (title, from, to) => {
      const source = sourceBy(title);
      source.properties[to] = source.properties[from] as FakeProperty;
      delete source.properties[from];
      for (const page of pages.values())
        if (page.parent.data_source_id === source.id) {
          page.properties[to] = page.properties[from] as Json;
          delete page.properties[from];
        }
    },
    dropProperty: (title, name) => {
      const source = sourceBy(title);
      delete source.properties[name];
      for (const page of pages.values()) if (page.parent.data_source_id === source.id) delete page.properties[name];
    },
    wait: (minutes) => void (clock += minutes),
  };
  return api;
}
