import { describe, expect, it } from "vitest";
import { sendAs } from "./fileKinds";
import { device, file, said, synced, textOf, title, WORDS, writes } from "./testing/device";
import { createFakeNotion, type FakePage } from "./testing/fakeNotion";

const MB = 1024 * 1024;
const only = async (files: Parameters<typeof synced>[1]) => {
  const world = await synced({ entries: [], tasks: [] }, files);
  const page = (name: string) => world.notion.row("Documents", name);
  return { ...world, page };
};

describe("ILIAS's documents in Notion", () => {
  it("attaches the file and opens it on its page, with where it is in ILIAS", async () => {
    const { notion, page } = await only([file("a", { folder: "Lecture › Week 1" })]);
    const slides = page("Slides a");
    expect(said(notion.attached(slides))).toBe("a v1");
    expect(said(notion.shown(slides))).toBe("a v1");
    expect(slides.properties).toMatchObject({
      Module: { select: { name: "M1 Maths" } },
      Changed: { date: { start: "2026-11-02" } },
      ILIAS: { url: "https://ilias.example.org/1" },
    });
    expect([textOf(slides, "Folder"), textOf(slides, "Hint")]).toEqual(["Lecture › Week 1", ""]);
  });

  it("puts a new version in the old one's place and leaves the notes and the student's title", async () => {
    const { notion, phone, page } = await only([file("a")]);
    const slides = page("Slides a");
    slides.blocks.push({ type: "paragraph", id: "note" });
    notion.edit(slides, { Name: title("Chapter 1") });
    phone.files = [file("a", { version: "v2" })];
    await phone.sync();
    expect(notion.rows("Documents")).toHaveLength(1);
    const now = page("Chapter 1");
    expect([said(notion.attached(now)), said(notion.shown(now))]).toEqual(["a v2", "a v2"]);
    expect(now.blocks.map((block) => block.type)).toEqual(["pdf", "paragraph"]);
  });

  it("links what Notion doesn't take, says why, and sends it once the workspace takes more", async () => {
    const files = [
      file("big", { size: 6 * MB }),
      file("data", { name: "Survey.dta" }),
      file("talk", { version: null, name: "Talk.mp4" }),
      file("scan", { version: null, size: 80 * MB }),
    ];
    const notion = createFakeNotion();
    // The free plan's.
    notion.limit = 5 * MB;
    const phone = device(notion, { entries: [], tasks: [] }, files);
    await phone.sync();
    const page = (name: string) => notion.row("Documents", name);
    expect(files.map(({ title: name }) => textOf(page(name), "Hint"))).toEqual([
      WORDS.tooLarge,
      WORDS.notTaken,
      WORDS.notTaken,
      WORDS.notHere,
    ]);
    expect(notion.attached(page("Slides big"))).toBeUndefined();
    const before = writes(notion);
    await phone.sync();
    expect(writes(notion)).toBe(before);
    notion.limit = 5 * 1024 * MB;
    await phone.sync();
    expect(said(notion.attached(page("Slides big")))).toBe("big v1");
    expect(said(notion.shown(page("Slides big")))).toBe("big v1");
    expect(textOf(page("Slides big"), "Hint")).toBe("");
  });

  it("shows a new version only in its own viewer, wherever the student has moved it", async () => {
    const { notion, phone, page } = await only([file("a"), file("b"), file("c")]);
    // Before it a PDF of the student's own; below more notes than one answer holds; in a column.
    page("Slides a").blocks.unshift(notion.ownPdf("mine"));
    page("Slides b").blocks.unshift(...Array.from({ length: 100 }, (_, at) => ({ type: "paragraph", id: `b${at}` })));
    const c = page("Slides c");
    c.blocks = [{ type: "column_list", id: "columns", children: c.blocks }];
    phone.files = phone.files.map((one) => ({ ...one, version: "v2" }));
    await phone.sync();
    expect(["a", "b", "c"].map((id) => said(notion.shown(page(`Slides ${id}`))))).toEqual(["a v2", "b v2", "c v2"]);
    expect(page("Slides a").blocks[0]).toMatchObject({ created_by: { id: "student" } });
  });

  it("leaves the student's own PDF alone after they took the app's viewer away", async () => {
    const { notion, phone, page } = await only([file("a")]);
    page("Slides a").blocks = [notion.ownPdf("mine")];
    const mine = structuredClone(page("Slides a").blocks);
    phone.files = [file("a", { version: "v2" })];
    await phone.sync();
    expect(page("Slides a").blocks).toEqual(mine);
    expect(said(notion.attached(page("Slides a")))).toBe("a v2");
  });

  it("knows another device's viewer by who made the page, and leaves a PDF of someone else's alone", async () => {
    const { notion, phone, page } = await only([file("a"), file("b")]);
    const tablet = { object: "user", id: "tablet" };
    for (const name of ["Slides a", "Slides b"]) page(name).created_by = tablet;
    page("Slides a").blocks = [notion.ownPdf("tablet's", tablet)];
    page("Slides b").blocks = [notion.ownPdf("a friend's", { object: "user", id: "friend" })];
    const friends = structuredClone(page("Slides b").blocks);
    const before = structuredClone(page("Slides a").blocks);
    phone.files = phone.files.map((one) => ({ ...one, version: "v2" }));
    await phone.sync();
    expect(page("Slides b").blocks).toEqual(friends);
    expect(page("Slides a").blocks).toHaveLength(1);
    expect(page("Slides a").blocks).not.toEqual(before);
  });

  it("shows a new version of another kind instead of the old one, and nothing where that kind has no viewer", async () => {
    const { notion, phone, page } = await only([file("a"), file("b"), file("c")]);
    const note = { type: "paragraph", id: "note" };
    page("Slides a").blocks = [
      { type: "column_list", id: "columns", children: [...page("Slides a").blocks, { type: "divider", id: "line" }] },
    ];
    page("Slides b").blocks.push(note);
    page("Slides c").blocks = [note];
    phone.files = [
      file("a", { version: "v2", name: "Slides.png" }),
      file("b", { version: "v2", name: "Slides.docx" }),
      file("c", { version: "v2", name: "Slides.png" }),
    ];
    await phone.sync();
    expect(said(notion.shown(page("Slides a")))).toBe("a v2");
    expect(page("Slides a").blocks).toMatchObject([{ type: "image" }, { children: [{ type: "divider" }] }]);
    expect([page("Slides b").blocks, page("Slides c").blocks]).toEqual([[note], [note]]);
    expect(said(notion.attached(page("Slides b")))).toBe("b v2");
  });

  it("links a file whose annotations took it over the limit, and one Notion refuses all the same", async () => {
    const notion = createFakeNotion();
    notion.limit = 5000;
    const phone = device(notion, { entries: [], tasks: [] }, [file("a")]);
    const content = phone.content;
    phone.content = async () => new Uint8Array(6000).fill(1);
    await phone.sync();
    const page = () => notion.row("Documents", "Slides a");
    expect(textOf(page(), "Hint")).toBe(WORDS.tooLarge);
    phone.content = content;
    notion.refusesFiles = true;
    await phone.sync();
    expect(textOf(page(), "Hint")).toBe(WORDS.refused);
    expect(phone.refused).toEqual(["validation_error"]);
    notion.refusesFiles = false;
    const before = writes(notion);
    await phone.sync();
    expect(writes(notion)).toBe(before);
    phone.files = [file("a", { version: "v2" })];
    await phone.sync();
    expect([said(notion.attached(page())), said(notion.shown(page())), textOf(page(), "Hint")]).toEqual([
      "a v2",
      "a v2",
      "",
    ]);
  });

  it("sends a large file in parts and every byte in its place", async () => {
    const notion = createFakeNotion();
    const bytes = Uint8Array.from({ length: 21 * MB }, (_, at) => (at * 31 + (at >> 16)) % 256);
    const phone = device(notion, { entries: [], tasks: [] }, [file("scan", { size: bytes.length })]);
    phone.content = async () => bytes;
    await phone.sync();
    expect(notion.requests.filter((request) => /send$|complete$/.test(request))).toHaveLength(4);
    const got = notion.attached(notion.row("Documents", "Slides scan"))?.bytes ?? new Uint8Array();
    expect(got.length).toBe(bytes.length);
    expect(got.every((byte, at) => byte === bytes[at])).toBe(true);
  });

  it("uploads nothing twice: not at the next sync, not after a rename, not from a second device", async () => {
    const { notion, phone } = await only([file("a"), file("mob:x@7")]);
    const uploads = () => notion.requests.filter((request) => request.endsWith("/send")).length;
    expect(uploads()).toBe(2);
    phone.files = [file("a", { title: "Slides A", folder: "Moved" }), file("mob:x@7")];
    await phone.sync();
    expect(textOf(notion.row("Documents", "Slides A"), "Folder")).toBe("Moved");
    const tablet = device(notion, { entries: [], tasks: [] }, phone.files);
    await tablet.sync();
    expect(uploads()).toBe(2);
    expect(notion.rows("Documents")).toHaveLength(2);
  });

  it("sends a new version from one of two devices", async () => {
    const { notion, phone } = await only([file("a")]);
    const tablet = device(notion, { entries: [], tasks: [] }, [file("a")]);
    await tablet.sync();
    phone.files = tablet.files = [file("a", { version: "v2" })];
    await phone.sync();
    const before = notion.requests.length;
    await tablet.sync();
    expect(notion.requests.slice(before).filter((request) => request.includes("file_uploads"))).toEqual([]);
    expect(said(notion.shown(notion.row("Documents", "Slides a")))).toBe("a v2");
  });

  it("goes on where it was cut off, without uploading again what is there", async () => {
    const notion = createFakeNotion();
    const ids = ["a", "b", "c", "d"];
    const phone = device(
      notion,
      { entries: [], tasks: [] },
      ids.map((id) => file(id)),
    );
    const { content } = phone;
    phone.content = (id) => {
      if (id === "c") notion.state = "offline";
      return content(id);
    };
    expect((await phone.sync()).kind).toBe("stopped");
    expect(notion.rows("Documents")).toHaveLength(2);
    notion.state = "up";
    phone.content = content;
    expect((await phone.sync()).kind).toBe("done");
    expect(notion.requests.filter((request) => request.endsWith("/send"))).toHaveLength(4);
    expect(ids.map((id) => said(notion.attached(notion.row("Documents", `Slides ${id}`))))).toEqual(
      ids.map((id) => `${id} v1`),
    );
  });

  it("never deletes a page or makes one again: gone from ILIAS it stays, deleted by the student it stays away", async () => {
    const { notion, phone, page } = await only([file("a"), file("b")]);
    page("Slides b").in_trash = true;
    phone.files = [file("b", { version: "v2" })];
    await phone.sync();
    expect(notion.rows("Documents").map((one: FakePage) => textOf(one, "Name"))).toEqual(["Slides a"]);
  });
});

it("sends code as text, and knows what Notion doesn't take", () => {
  expect(sendAs("Lab 1.R")).toEqual({ name: "Lab 1.R.txt", type: "text/plain" });
  expect(sendAs("Slides.PDF")).toEqual({ name: "Slides.PDF", type: "application/pdf" });
  expect(["Survey.dta", "README", "Talk.mp4", "x.constructor", "x.__proto__"].map(sendAs)).toEqual(Array(5).fill(null));
});

it("attaches every kind it says Notion takes", async () => {
  const kinds = ["json", "svg", "py", "ics", "7z", "tiff", "ogg", "htm", "yml", "potx", "heic", "ipynb"];
  const { notion, phone } = await only(kinds.map((kind) => file(kind, { name: `Data.${kind}` })));
  expect(phone.refused).toEqual([]);
  expect(notion.rows("Documents").filter((page) => notion.attached(page))).toHaveLength(kinds.length);
});
