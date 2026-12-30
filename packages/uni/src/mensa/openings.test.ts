import { describe, expect, it } from "vitest";
import { fakeSession, routes } from "../http/fakeTransport";
import { canteenOf } from "./canteens";
import { fetchOpenings, readOpenings } from "./openings";

// The overview's markup (checked against the live page on 29.12.2026) with invented lines.
const line = (label: string, text: string) => `
  <div class="opening_hours--time">
    <div> ${label} </div>
    <div> ${text} </div>
  </div>`;
const block = (title: string, ...lines: string[]) => `
  <div class="opening_hours">
    <div class="opening_hours--img"><picture><img alt="Bild"></picture></div>
    <div class="opening_hours--content">
      <div class="title">${title}</div>
      <div class="hr hr-short"><span class="hr-inner"></span></div>${lines.join("")}
      <a class="google-maps" href="https://www.google.com/maps/"><p>Adresse auf Google Maps</p></a>
    </div>
  </div>`;
const page = (...blocks: string[]) => `<html><body><main>${blocks.join("")}</main></body></html>`;

const read = (...lines: string[]) => {
  const result = readOpenings(page(block("Morgenstelle", ...lines)));
  if (result.kind !== "openings") throw new Error("not read");
  return result.canteens.morgenstelle;
};

describe("readOpenings", () => {
  it("keeps every line as written and reads the closure over the new year into its days", () => {
    expect(
      read(line("Mo - Fr", "11:30 Uhr - 14:00 Uhr"), line("23.12.26.-06.01.27", "geschlossen"), line("Neu", "Grill")),
    ).toEqual({
      lines: [
        { label: "Mo - Fr", text: "11:30 Uhr - 14:00 Uhr" },
        { label: "23.12.26.-06.01.27", text: "geschlossen" },
        { label: "Neu", text: "Grill" },
      ],
      closures: [{ start: "2026-12-23", end: "2027-01-06" }],
      closed: false,
    });
  });

  it.each([
    ["23.12.-06.01.27", "2026-12-23", "2027-01-06"],
    ["02.04. – 06.04.2027", "2027-04-02", "2027-04-06"],
    ["14.05.27", "2027-05-14", "2027-05-14"],
    ["vom 1.8.27 bis zum 15.8.27", "2027-08-01", "2027-08-15"],
  ])("reads %s", (label, start, end) => {
    expect(read(line(label, "geschlossen"))?.closures).toEqual([{ start, end }]);
  });

  it.each(["31.02.27-05.03.27", "06.01.27-23.12.26", "in den Ferien", "23.12.-06.01."])(
    "reads no days out of %s, and keeps the line",
    (label) => {
      const opening = read(line(label, "geschlossen"));
      expect(opening?.closures).toEqual([]);
      expect(opening?.lines).toHaveLength(1);
    },
  );

  it("reads other hours in a range of days as no closure", () => {
    expect(read(line("15.02.27-10.04.27", "11:30 Uhr - 13:30 Uhr"))?.closures).toEqual([]);
  });

  it("knows a canteen closed until further notice", () => {
    expect(read(line("Aktuell", "geschlossen"))?.closed).toBe(true);
  });

  it("reads only from the first block on, whatever the page's menus before it leave open", () => {
    const blocks = block("Morgenstelle", line("Mo - Fr", "11:30 Uhr - 14:00 Uhr"), line("14.05.27", "geschlossen"));
    const result = readOpenings(`<html><body><nav><textarea>Suche</nav>${blocks}</body></html>`);
    expect(result.kind === "openings" && result.canteens.morgenstelle).toMatchObject({
      closures: [{ start: "2027-05-14", end: "2027-05-14" }],
      closed: false,
    });
  });

  it.each([
    ["single quotes", "<div class='opening_hours'>"],
    ["a second class", '<div class="wide opening_hours extra">'],
    ["no quotes", "<div id=mm class=opening_hours>"],
    ["a < in a value before the class", '<div title="a < b" class="opening_hours">'],
    ["a tag in a value before the class", `<div title='a <b> "c"' class="opening_hours">`],
  ])("keeps a first block written with %s", (_, tag) => {
    const first = block("Morgenstelle", line("14.05.27", "geschlossen")).replace('<div class="opening_hours">', tag);
    const result = readOpenings(page(first, block("Prinz Karl", line("Aktuell", "geschlossen"))));
    expect(result).toMatchObject({
      kind: "openings",
      canteens: {
        morgenstelle: { lines: [{ label: "14.05.27" }], closures: [{ start: "2027-05-14", end: "2027-05-14" }] },
        "prinz-karl": { closed: true },
      },
    });
  });

  it("leaves out canteens the app has no plan for, and never reads another page as an overview", () => {
    const both = readOpenings(
      page(block("Theologicum", line("Fr", "09:00")), block("Prinz Karl", line("Fr", "09:00"))),
    );
    expect(both.kind === "openings" && Object.keys(both.canteens)).toEqual(["prinz-karl"]);
    expect(readOpenings("<html>Wartung</html>")).toEqual({ kind: "unrecognised" });
    expect(readOpenings(page(block("Theologicum", line("Fr", "09:00"))))).toEqual({ kind: "unrecognised" });
  });
});

describe("fetchOpenings", () => {
  const canteen = canteenOf("morgenstelle")!;
  const path = "GET www.my-stuwe.de/oeffnungszeiten/";

  it("reads the overview through a mensa session, and says when the site fails", async () => {
    const body = page(block("Morgenstelle", line("Mo - Fr", "11:30 Uhr - 14:00 Uhr")));
    const up = fakeSession(routes({ [path]: { status: 200, body } }), "mensa");
    expect((await fetchOpenings(up.session, canteen)).kind).toBe("openings");
    const down = fakeSession(routes({ [path]: { status: 503, body: "" } }), "mensa");
    expect(await fetchOpenings(down.session, canteen)).toEqual({ kind: "unavailable", status: 503 });
  });
});
