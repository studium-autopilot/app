/**
 * A stand-in for Notion's API in memory, for the tests and the web harness: as strict as the real one about what the sync sends
 * (known fields only, values of the property's type, a parent that exists), so a request Notion would refuse fails here too.
 * `state` sets how it behaves; the helpers do what a student does in Notion.
 */
import type { NotionHttp, NotionRequest } from "../client";
import {
  APP,
  only,
  plainText,
  Refused,
  refuse,
  STUDENT,
  type FakePage,
  type FakeProperty,
  type FakeSource,
  type FakeView,
  type Json,
} from "./fakeValues";
import { fakeFiles, type FakeFile } from "./fakeFiles";
import { fakePages } from "./fakePages";
import { fakeViews } from "./fakeViews";

export { plainText, type FakePage } from "./fakeValues";

type Answer = { status: number; body: unknown; retryAfter: number | null };

export type FakeNotionState = "up" | "offline" | "login" | "limited" | "blocked";

export interface FakeNotion {
  http: NotionHttp;
  state: FakeNotionState;
  /** How long "limited" asks to wait. */
  pauseSeconds: number;
  /** Every request that got an answer, as method and path. */
  readonly requests: string[];
  readonly pages: Map<string, FakePage>;
  readonly sources: Map<string, FakeSource>;
  readonly views: FakeView[];
  /** How many more times a view is made or named before the connection fails. */
  viewsLeft: number;
  /** The largest file it takes, in bytes: the Education Plan's until a test sets another. */
  limit: number;
  /** The file a page has attached, and the one its viewer shows. */
  attached(page: FakePage): FakeFile | undefined;
  shown(page: FakePage): FakeFile | undefined;
  /** Refuses every file. */
  refusesFiles: boolean;
  /** A PDF of the student's own as a block, or of `by`'s, to put on a page. */
  ownPdf(name: string, by?: Json): Json;
  /** The request, as method and path, that gets no answer. */
  failAt: string | null;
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
  /** Makes a column a number: its values go, its id and its note stay. */
  retype(title: string, name: string): void;
  /** How many rows one query finds at most, as at Notion's 10,000. */
  queryLimit: number;
  /** A text column of the student's own. */
  addColumn(title: string, name: string): void;
  /** Gives the database another name. */
  retitle(title: string, to: string): void;
  /** Puts the database in the trash. */
  trash(title: string): void;
  /** Later pages are made this many minutes later. */
  wait(minutes: number): void;
}

/** `perPage`: how many rows one answer to a query holds. */
export function createFakeNotion(perPage = 100): FakeNotion {
  let count = 0;
  const newId = () => `00000000-0000-4000-8000-${String(++count).padStart(12, "0")}`;
  const pageStore = fakePages(
    newId,
    (file) => store.has(file),
    () => api.refuse,
  );
  const { pages, createdAt, setProperties, addPage, addProperties } = pageStore;
  const store = fakeFiles(newId, pages, createdAt);
  const sources = new Map<string, FakeSource>();
  const viewStore = fakeViews(newId, sources);
  const { views } = viewStore;
  const requests: string[] = [];

  const sourceObject = (source: FakeSource): Json => ({
    object: "data_source",
    id: source.id,
    in_trash: source.in_trash,
    parent: { type: "database_id", database_id: source.database },
    database_parent: { type: "workspace", workspace: true },
    properties: Object.fromEntries(Object.entries(source.properties).map(([name, p]) => [name, { ...p, name }])),
  });
  const databaseObject = (source: FakeSource): Json => ({
    object: "database",
    id: source.database,
    in_trash: source.in_trash,
    url: `https://app.notion.com/p/${source.database.replace(/-/g, "")}`,
    data_sources: [{ id: source.id, name: source.title }],
  });
  const pageObject = (page: FakePage): Json => ({ object: "page", ...page, blocks: undefined });

  function answer(request: NotionRequest): Json | null {
    const { method, path, body } = request;
    const [route = "", query = ""] = path.split("?");
    const [kind = "", id = "", rest = ""] = route.split("/");
    const sent = (body ?? {}) as Json;
    const said = store.answer(request, sent);
    if (said !== undefined) return said;
    if (method === "GET") {
      if (kind === "pages") return pages.has(id) ? pageObject(pages.get(id) as FakePage) : null;
      if (kind === "data_sources") return sources.has(id) ? sourceObject(sources.get(id) as FakeSource) : null;
      if (kind === "databases") {
        const source = [...sources.values()].find((one) => one.database === id);
        return source ? databaseObject(source) : null;
      }
      if (kind === "views" && id) return viewStore.get(id);
      if (kind === "views") return viewStore.list(new URLSearchParams(query).get("database_id"));
    }
    if (method === "POST" && kind === "search") {
      // By name it returns what only sounds alike, too: nothing may rely on it.
      only(sent, ["filter", "sort", "page_size", "start_cursor"], "search");
      const all = [...sources.values()].filter((source) => !source.in_trash);
      const from = Number(sent.start_cursor ?? 0);
      const more = from + perPage < all.length;
      return {
        results: all.slice(from, from + perPage).map(sourceObject),
        has_more: more,
        next_cursor: more ? String(from + perPage) : null,
      };
    }
    if (method === "POST" && kind === "data_sources" && rest === "query") {
      const source = sources.get(id);
      if (!source) return null;
      only(sent, ["page_size", "sorts", "start_cursor", "filter"], "query");
      const wanted = new URLSearchParams(query).getAll("filter_properties");
      for (const name of wanted) if (!source.properties[name]) refuse(`${name} is unknown`);
      const found = [...pages.values()].filter((page) => page.parent.data_source_id === id && !page.in_trash);
      const all = found.slice(0, api.queryLimit);
      const from = Number(sent.start_cursor ?? 0);
      return {
        results: all.slice(from, from + perPage).map((page) => ({
          ...pageObject(page),
          properties: Object.fromEntries(Object.entries(page.properties).filter(([name]) => wanted.includes(name))),
        })),
        has_more: from + perPage < all.length,
        next_cursor: from + perPage < all.length ? String(from + perPage) : null,
        request_status: { type: all.length < found.length ? "incomplete" : "complete" },
      };
    }
    if (method === "PATCH" && kind === "data_sources") {
      const source = sources.get(id);
      if (!source) return null;
      only(sent, ["properties"], "data source");
      for (const [key, raw] of Object.entries(sent.properties as Json)) {
        const property = Object.values(source.properties).find((one) => one.id === key) ?? refuse(`${key} is unknown`);
        // Notion takes a description only together with the column's type.
        if (!(property.type in (raw as Json))) refuse(`${key}: no type`);
        property.description = String((raw as Json).description);
      }
      return sourceObject(source);
    }
    if (method === "POST" && kind === "pages") {
      only(sent, ["parent", "properties", "icon", "children", "notifications"], "page");
      const parent = sent.parent as Json;
      const source = sources.get(String(parent.data_source_id));
      if (!source) return null;
      const blocks = ((sent.children ?? []) as Json[]).map(store.block);
      return pageObject(addPage(parent, sent.properties as Json, source, APP, blocks));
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
      only(sent, ["parent", "title", "icon", "initial_data_source"], "database");
      if ((sent.parent as Json).workspace !== true) refuse("database: no parent");
      const title = String((((sent.title as Json[])[0] as Json).text as Json).content);
      const source: FakeSource = { id: newId(), database: newId(), title, in_trash: false, properties: {} };
      sources.set(source.id, source);
      addProperties(source, (sent.initial_data_source as Json).properties as Json);
      views.push({ id: newId(), database: source.database, body: { type: "table", name: "Default view" } });
      return databaseObject(source);
    }
    if (kind === "views") return viewStore.write(id, sent);
    return refuse(`${method} ${path} is not Notion's`);
  }

  const sourceBy = (title: string) =>
    [...sources.values()].reverse().find((source) => source.title === title) ?? refuse(`no database ${title}`);
  const api: FakeNotion = {
    state: "up",
    pauseSeconds: 2,
    requests,
    pages,
    sources,
    views,
    refuse: null,
    failAt: null,
    viewsLeft: Infinity,
    queryLimit: Infinity,
    get limit() {
      return store.limit;
    },
    set limit(bytes) {
      store.limit = bytes;
    },
    get refusesFiles() {
      return store.refuses;
    },
    set refusesFiles(on) {
      store.refuses = on;
    },
    ownPdf: store.own,
    attached: (page) => {
      const files = Object.values(page.properties).find((p) => p.type === "files")?.files as Json[] | undefined;
      return store.at((files?.[0]?.file as Json | undefined)?.url);
    },
    shown: (page) => {
      const blocks = page.blocks.flatMap((one) => [one, ...((one.children ?? []) as Json[])]);
      const block = blocks.find((one) => (one.type === "pdf" || one.type === "image") && one.created_by === APP);
      return store.at(((block?.[String(block.type)] as Json | undefined)?.file as Json | undefined)?.url);
    },
    async http(request): Promise<Answer | null> {
      if (api.state === "offline") return null;
      const asked = `${request.method} ${request.path.split("?")[0] ?? ""}`;
      if (api.failAt === asked) return null;
      if (/^(?:POST|PATCH) views/.test(asked) && --api.viewsLeft < 0) return null;
      requests.push(asked);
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
        return error(429, "rate_limited", api.pauseSeconds);
      }
      try {
        // As over the network: what isn't JSON is lost.
        const said = answer({ ...request, body: JSON.parse(JSON.stringify(request.body ?? {})) as unknown });
        if (said === null) return error(404, "object_not_found");
        return { status: 200, body: JSON.parse(JSON.stringify(said)) as unknown, retryAfter: null };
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
      return addPage({ type: "data_source_id", data_source_id: source.id }, properties, source, STUDENT);
    },
    duplicate: (page) => {
      const copy: FakePage = {
        ...structuredClone(page),
        id: newId(),
        created_time: createdAt(),
        created_by: STUDENT,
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
    retype: (title, name) => {
      const source = sourceBy(title);
      source.properties[name] = { ...(source.properties[name] as FakeProperty), type: "number" };
      for (const page of pages.values())
        if (page.parent.data_source_id === source.id)
          page.properties[name] = { id: source.properties[name].id, type: "number", number: null };
    },
    addColumn: (title, name) => {
      const source = sourceBy(title);
      addProperties(source, { [name]: { rich_text: {} } });
      for (const page of pages.values())
        if (page.parent.data_source_id === source.id)
          page.properties[name] = { id: source.properties[name]?.id, type: "rich_text", rich_text: [] };
    },
    retitle: (title, to) => void (sourceBy(title).title = to),
    trash: (title) => void (sourceBy(title).in_trash = true),
    wait: pageStore.wait,
  };
  return api;
}
