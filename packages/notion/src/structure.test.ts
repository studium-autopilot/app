import { describe, expect, it } from "vitest";
import { device, file, said, synced } from "./testing/device";
import { createFakeNotion, type FakePage } from "./testing/fakeNotion";

const filesOnly = (notion: ReturnType<typeof createFakeNotion>, version = "v1") => {
  const one = device(notion, { entries: [], tasks: [] }, [file("a", { version })]);
  one.parts = ["files"];
  return one;
};

describe("a part's database found again", () => {
  it("is filled in every column the student renamed", async () => {
    const { notion } = await synced({ entries: [], tasks: [] }, [file("a")]);
    notion.rename("Documents", "File", "Attachment");
    // The old name is a column of the student's own now.
    notion.addColumn("Documents", "File");
    await filesOnly(notion, "v2").sync();
    const page = notion.rows("Documents")[0] as FakePage;
    expect(said(notion.attached(page))).toBe("a v2");
  });

  it("is found behind any number of others, and none is made while the search isn't through", async () => {
    const notion = createFakeNotion(1);
    await filesOnly(notion).sync();
    const [id, source] = [...notion.sources][0] ?? [];
    notion.sources.clear();
    for (let at = 0; at < 30; at++)
      notion.sources.set(`other${at}`, {
        id: `other${at}`,
        database: `d${at}`,
        title: "x",
        in_trash: false,
        properties: {},
      });
    if (id && source) notion.sources.set(id, source);
    const tablet = filesOnly(notion);
    expect((await tablet.sync(20)).kind).toBe("stopped");
    expect(notion.sources.size).toBe(31);
    expect((await tablet.sync()).kind).toBe("done");
    expect(notion.sources.size).toBe(31);
    expect(notion.rows("Documents")).toHaveLength(1);
  });

  it.each([1, 2, 3, 4])("gets the views its setup was cut off before: %i of them made", async (made) => {
    const notion = createFakeNotion();
    const phone = device(notion);
    phone.parts = ["entries"];
    notion.viewsLeft = made - 1;
    expect((await phone.sync()).kind).toBe("stopped");
    notion.viewsLeft = Infinity;
    const tablet = device(notion);
    tablet.parts = ["entries"];
    await tablet.sync();
    expect(notion.views.map((view) => view.body.name)).toEqual(["Month", "Week", "Next", "All"]);
    // Finished, it is the student's: a view they took away isn't made again.
    notion.views.shift();
    await device(notion).sync();
    expect(notion.views.filter((view) => view.body.name === "Month")).toHaveLength(0);
  });
});
