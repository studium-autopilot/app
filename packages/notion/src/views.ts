/** The views a part's database starts with: made once, the student's from then on. A setup cut off makes only those missing. */
import { isJson, NotionStop, type Json, type NotionClient } from "./client";
import { PROPS, type NotionWords, type PropName, type SourceName } from "./model";
import type { SourceRef } from "./state";

export async function makeViews(
  client: NotionClient,
  ref: SourceRef,
  name: SourceName,
  words: NotionWords,
): Promise<void> {
  const idOf = (prop: PropName) => (prop === "title" ? "title" : (ref.props[prop] ?? prop));
  const shown = (props: readonly PropName[]) =>
    (PROPS[name] as readonly PropName[]).map((prop) => ({ property_id: idOf(prop), visible: props.includes(prop) }));
  const table = (props: readonly PropName[], more: Json = {}): Json => ({
    configuration: { type: "table", properties: shown(props), ...more },
  });
  const by = (prop: PropName, direction: "ascending" | "descending") => [{ property: idOf(prop), direction }];
  const list = await client.find(`views?database_id=${ref.database}`);
  const ids = (Array.isArray(list?.results) ? list.results.filter(isJson) : []).map((view) => view.id);
  const first = ids[0];
  if (typeof first !== "string") throw new NotionStop("refused", "no_view");
  const there = new Set<unknown>();
  if (ids.length > 1) for (const id of ids) there.add((await client.find(`views/${String(id)}`))?.name);
  /** The table Notion makes by itself becomes the view of everything, before any other is made. */
  const nameDefault = async (view: string, body: Json) => {
    if (ids.length === 1) await client.send("PATCH", `views/${first}`, { name: view, ...body });
  };
  // Each goes first, so the last one made is the view that opens.
  const add = async (view: string, type: string, body: Json) => {
    if (there.has(view)) return;
    await client.send("POST", "views", {
      database_id: ref.database,
      data_source_id: ref.source,
      name: view,
      type,
      position: { type: "start" },
      ...body,
    });
  };

  if (name === "files") {
    const columns: readonly PropName[] = ["title", "module", "folder", "file", "changed", "hint"];
    await nameDefault(words.views.newest, { sorts: by("changed", "descending"), ...table(columns) });
    await add(words.views.byModule, "table", {
      sorts: by("folder", "ascending"),
      ...table(
        columns.filter((prop) => prop !== "module"),
        { group_by: { type: "select", property_id: idOf("module"), sort: { type: "ascending" } } },
      ),
    });
    return;
  }
  if (name === "tasks") {
    const columns: readonly PropName[] = ["title", "done", "when", "module"];
    await nameDefault(words.views.allTasks, table(columns));
    await add(words.views.open, "table", {
      filter: { property: idOf("done"), checkbox: { equals: false } },
      sorts: by("when", "ascending"),
      ...table(columns),
    });
    return;
  }
  await nameDefault(words.views.all, {
    sorts: by("when", "ascending"),
    ...table(["title", "when", "kind", "module", "place", "hint", "done"]),
  });
  const calendar = (range: "month" | "week"): Json => ({
    configuration: {
      type: "calendar",
      date_property_id: idOf("when"),
      view_range: range,
      properties: shown(["title", "place", "hint"]),
    },
  });
  await add(words.views.upcoming, "table", {
    filter: {
      and: [
        { property: idOf("when"), date: { next_year: {} } },
        { property: idOf("done"), checkbox: { equals: false } },
        {
          or: (["exam", "deadline", "registration"] as const).map((kind) => ({
            property: idOf("kind"),
            select: { equals: words.kinds[kind].name },
          })),
        },
      ],
    },
    sorts: by("when", "ascending"),
    ...table(["title", "when", "kind", "module", "done"]),
  });
  await add(words.views.week, "calendar", calendar("week"));
  await add(words.views.month, "calendar", calendar("month"));
}
