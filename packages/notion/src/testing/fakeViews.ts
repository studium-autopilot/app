/** The stand-in's views: what a view may name, as Notion checks it. */
import { only, refuse, type FakeSource, type FakeView, type Json } from "./fakeValues";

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
