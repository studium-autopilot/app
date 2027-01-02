import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LINKED_PAGES } from "@studium-autopilot/bridge";
import { expect, it } from "vitest";
import { holdOutsideLink } from "./outsideLink";
import { takeStartLink } from "./startLink";

/** Pages no link opens on Windows, each for its reason. A new page goes here or into `LINKED_PAGES`. */
const NOT_BY_LINK = [
  // About something chosen in the app; alone they are empty.
  "gruppe",
  "import",
  "kapitel",
  "karte",
  "ki-stapel",
  "modulstatus",
  "sitzung",
  // Opened by `/approve/<token>` only.
  "ki-bestaetigen",
  // Before the first start only.
  "verbinden",
  // Not in a release.
  "debug-mail",
  "debug-ui",
  "debug-widgets",
];

it("knows for every page of the app whether a link opens it on Windows", () => {
  const app = fileURLToPath(new URL("../../app/", import.meta.url));
  const pages = [...readdirSync(app), ...readdirSync(`${app}(seiten)`)]
    .filter((name) => !/^[_+(]/.test(name) && name !== "index.tsx")
    .map((name) => name.replace(/\.tsx$/, ""));
  const gone = ["", "anmeldungen", "stundenplan"];
  expect([...new Set(pages)].sort()).toEqual(
    [...[...LINKED_PAGES].filter((page) => !gone.includes(page)), ...NOT_BY_LINK].sort(),
  );
});

it("holds what the Windows app's main process hands over: a page, a gone one's place, an approval's sheet, never the first start", () => {
  const opened = (route: string) => (holdOutsideLink(route, true) ? takeStartLink({ key: "root" }) : "nothing");
  const token = "Ab3_-".repeat(20);
  expect(opened("/studium/B180")).toEqual(["/studium", "/studium/B180"]);
  expect(opened("/anmeldungen")).toEqual(["/termine?ab=laeuft"]);
  expect(opened(`/approve/${token}`)).toEqual([`/ki-bestaetigen?anfrage=${token}`]);
  expect(opened("/einrichtung?von=obsidian")).toBe("nothing");
});
