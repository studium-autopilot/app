/** A deck passed on as a file, for apps/desktop/scripts/smoke.mjs. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export async function checkDeckFile({ app, page, profile, QUERY, step, fail }) {
  // A deck's "Weitergeben" saves a file as a download: Windows' own dialog, answered here by a path.
  const deckFile = join(profile, "Stapel.txt");
  await app.evaluate(({ session }, path) => {
    session.defaultSession.once("will-download", (_event, item) => {
      globalThis.saDownload = item.getFilename();
      item.setSavePath(path);
    });
  }, deckFile);
  await page.evaluate((query) => window.location.assign(`/${query}&saRoute=/karteikarten/demo-deck-b180`), QUERY);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await page.getByRole("button", { name: "Stapel", exact: true }).last().click();
  await page.getByText("Weitergeben", { exact: true }).last().click();
  await page.getByText("Datei für diese App", { exact: true }).last().click();
  for (let i = 0; i < 100 && !existsSync(deckFile); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  const deckName = await app.evaluate(() => globalThis.saDownload);
  const deckText = existsSync(deckFile) ? readFileSync(deckFile, "utf8") : "";
  step(`Weitergeben: ${deckName ?? "nothing saved"}, ${deckText.length} characters`);
  if (deckName !== "Jahresabschluss – Buchführung.txt" || !deckText.includes("Bilanzgleichung")) fail("Weitergeben");
}
