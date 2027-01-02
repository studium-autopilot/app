/**
 * Choosing another folder for the documents (`src/main/files/home.ts`): Einstellungen's row opens Windows' dialog (answered here, so none
 * shows), every file moves with its bytes, its time and its mark, a document opens from the new place, and while the folder is gone the row
 * says so and nothing is made in its place.
 */
/* global document, window -- inside page.evaluate, which runs in the page */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Every file below `folder` as path, time, hash and mark, sorted. */
const listing = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((full) => {
      const mark = `${full}:Zone.Identifier`;
      const zone = process.platform === "win32" && existsSync(mark) ? readFileSync(mark, "utf8").trim() : "";
      const hash = createHash("sha256").update(readFileSync(full)).digest("hex");
      return [relative(folder, full), Math.floor(statSync(full).mtimeMs), hash, zone].join(" | ");
    })
    .sort();

export async function checkFolderMove({ app, page, query, profile, documents, step, fail }) {
  const picked = join(profile, "Anderes Laufwerk & Übung");
  const target = join(picked, "Studium Autopilot");
  mkdirSync(picked, { recursive: true });
  const go = async (route) => {
    await page.evaluate((search) => window.location.assign(`/${search}`), `${query}&saRoute=${route}`);
    await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  };
  const shows = (text) =>
    page.waitForFunction((wanted) => document.body.innerText.includes(wanted), text, { timeout: 60_000 });

  await go("/einstellungen/daten");
  await shows("In Dokumente › Studium Autopilot");
  const before = listing(documents);
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
  }, picked);
  await page.getByText("Auf diesem PC").first().click();
  await shows(`In ${target}`);
  for (let i = 0; i < 100 && existsSync(documents); i++) await page.waitForTimeout(100);
  const after = listing(target);
  const marked = after.filter((line) => line.includes("ZoneId=3")).length;
  step(`folder: ${after.length} of ${before.length} files moved, ${marked} with the Mark-of-the-Web`);
  if (after.join("\n") !== before.join("\n")) fail("the moved files aren't the same");
  if (existsSync(documents)) fail(`left in the old folder: ${listing(documents).join("; ") || "empty folders"}`);

  await app.evaluate(() => void (globalThis.saOpened = []));
  await go("/studium/suche");
  await page.getByRole("search").getByRole("textbox").fill("Gewinnfunktion");
  await page.getByText("Gewinnfunktion G(x)").first().click();
  let opened = [];
  for (let i = 0; i < 100 && opened.length === 0; i++) {
    await page.waitForTimeout(100);
    opened = await app.evaluate(() => globalThis.saOpened);
  }
  step(`folder: a document opens from ${opened[0]?.includes(target) ? "the new one" : (opened[0] ?? "nowhere")}`);
  if (!opened[0]?.startsWith(`open ${target}`)) fail("a document didn't open from the new folder");

  renameSync(picked, `${picked} weg`);
  await go("/einstellungen/daten");
  await shows(`Die App erreicht ${target} nicht mehr.`);
  if (existsSync(target)) fail("the app made the missing folder again");
  renameSync(`${picked} weg`, picked);
  await go("/einstellungen/daten");
  await shows(`In ${target}`);
  step("folder: a missing one is said, never made again, and taken back once it is there");
}
