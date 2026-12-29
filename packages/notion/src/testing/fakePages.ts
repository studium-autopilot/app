/** The stand-in's pages: their columns' values, checked against the database they are in, and when and by whom they were made. */
import { addDays, type IsoDate } from "@studium-autopilot/core";
import { empty, only, plainText, refuse, stored, TYPES, type FakePage, type FakeSource, type Json } from "./fakeValues";

/** `uploaded`: whether a file is there; `refused`: writes whose title holds this are refused. */
export function fakePages(newId: () => string, uploaded: (file: string) => boolean, refused: () => string | null) {
  const pages = new Map<string, FakePage>();
  /** Minutes since the first page could be made. */
  let clock = 0;
  const createdAt = () => {
    const two = (n: number) => String(n).padStart(2, "0");
    const day = addDays("2026-11-11" as IsoDate, Math.floor(clock / 1440));
    return `${day}T${two(Math.floor(clock / 60) % 24)}:${two(clock % 60)}:00.000Z`;
  };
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
      created_time: createdAt(),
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
    createdAt,
    setProperties,
    addPage,
    addProperties,
    wait: (minutes: number) => void (clock += minutes),
  };
}
