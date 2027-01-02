/**
 * The text of the demo's PDFs through the PDF reader's process (`src/main/files/pdfText.ts`): the new version of B180's slides names
 * its changed pages, and Studium's search finds a word that stands only inside S100's slides and opens one of them. Runs once the
 * smoke stands in for `shell`, so nothing opens on the PC.
 */
export async function checkPdfText({ app, page, query, step, fail }) {
  // As `web-expect.mjs`: no soft hyphens or word joiners, no-break spaces as spaces.
  const shows = (text) =>
    page.waitForFunction(
      (wanted) =>
        document.body.innerText
          .replace(/[\u00ad\u2060]/g, "")
          .replace(/\s/g, " ")
          .includes(wanted),
      text,
      { timeout: 60_000 },
    );
  const go = async (route) => {
    await page.evaluate((search) => window.location.assign(`/${search}`), `${query}&saRoute=${route}`);
    await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  };
  await go("/unterlagen/neu");
  await shows("neue Fassung · S. 2–3");
  step("Unterlagen: the new version names its changed pages");

  await app.evaluate(() => void (globalThis.saOpened = []));
  await go("/studium/suche");
  await page.getByRole("search").getByRole("textbox").fill("Gewinnfunktion");
  await shows("Gewinnfunktion G(x)");
  await page.getByText("Gewinnfunktion").first().click();
  let opened = [];
  for (let i = 0; i < 100 && opened.length === 0; i++) {
    await page.waitForTimeout(100);
    opened = await app.evaluate(() => globalThis.saOpened);
  }
  step(`search: "Gewinnfunktion" found inside a PDF, which opens: ${opened[0]?.split("\\").pop() ?? "nothing"}`);
  if (opened.length !== 1 || !/^open .*S100.*\.pdf$/.test(opened[0])) fail("the hit inside a PDF didn't open it");
}
