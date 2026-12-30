/** A deck passed on as a file and as copied text, for apps/desktop/scripts/smoke.mjs. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export async function checkDeckFile({ app, page, profile, QUERY, step, fail }) {
  // A deck's "Weitergeben" saves a file as a download: Windows' own dialog, answered here by a path.
  const deckFile = join(profile, "Stapel.txt");
  await app.evaluate(
    ({ clipboard, session }, [path, ownClipboard]) => {
      session.defaultSession.once("will-download", (_event, item) => {
        item.setSavePath(path);
        // Only a finished one can be read: the file is there, and locked, before that.
        item.once("done", (_done, state) => (globalThis.saDownload = { name: item.getFilename(), state }));
      });
      if (ownClipboard) return;
      // A developer's clipboard stays as it is.
      let held = "";
      clipboard.writeText = async (text) => void (held = text);
      clipboard.readText = async () => held;
    },
    [deckFile, Boolean(process.env.CI)],
  );
  const handed = async (key) => {
    for (let i = 0; i < 100; i++) {
      const value = await app.evaluate((_electron, name) => globalThis[name], key);
      if (value !== undefined) return value;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return undefined;
  };
  const choose = async (label) => {
    await page.getByRole("button", { name: "Stapel", exact: true }).last().click();
    await page.getByText("Weitergeben", { exact: true }).last().click();
    await page.getByText(label, { exact: true }).last().click();
  };
  await page.evaluate((query) => window.location.assign(`/${query}&saRoute=/karteikarten/demo-deck-b180`), QUERY);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await choose("Datei für diese App");
  const saved = await handed("saDownload");
  const deckText = saved?.state === "completed" ? readFileSync(deckFile, "utf8") : "";
  step(`Weitergeben: ${saved?.name ?? "nothing saved"}, ${deckText.length} characters`);
  if (saved?.name !== "Jahresabschluss – Buchführung.txt" || !deckText.includes("Bilanzgleichung")) fail("Weitergeben");
  await choose("Für Quizlet kopieren");
  // The page says so only after the text was read back from the clipboard.
  await page.getByText(/^Kopiert\. Füg die Karten/).waitFor({ timeout: 10_000 });
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  step(`Für Quizlet kopieren: ${copied.length} characters`);
  if (!copied.includes("\t") || !copied.includes("Bilanzgleichung")) fail("Für Quizlet kopieren");
}
