/**
 * Closing the window over an unsent mail (`main.ts`, `will-prevent-unload`): Windows' question stands in for a click here, so the
 * smoke waits for nobody. "Weiterschreiben" keeps the window and the text, "Trotzdem schließen" ends the app.
 */
export async function checkUnsentMail({ app, page, query, step, fail }) {
  await page.evaluate((search) => window.location.assign(`/${search}&saRoute=/mail-neu`), query);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  const subject = page.getByRole("textbox", { name: "Betreff" });
  await subject.click();
  await page.keyboard.type("Noch nicht fertig");
  const close = (answer) =>
    app.evaluate(({ BrowserWindow, dialog }, button) => {
      globalThis.saAsked ??= [];
      dialog.showMessageBoxSync = (_window, options) => (globalThis.saAsked.push(options.buttons[button]), button);
      BrowserWindow.getAllWindows()[0].close();
    }, answer);
  // Twice: a window that stayed open must ask again.
  for (let i = 0; i < 2; i++) {
    await close(0);
    await page.waitForTimeout(1_500);
  }
  const asked = await app.evaluate(() => globalThis.saAsked);
  const text = await subject.inputValue();
  step(`closing over an unsent mail: ${asked.join(", ") || "nothing asked"}; the subject reads "${text}"`);
  if (asked.join() !== "Weiterschreiben,Weiterschreiben" || text !== "Noch nicht fertig") fail("the unsent mail");
  const ended = new Promise((resolve) => app.once("close", () => resolve(true)));
  // The evaluation may end with the app.
  await close(1).catch(() => undefined);
  const closed = await Promise.race([ended, new Promise((resolve) => setTimeout(() => resolve(false), 15_000))]);
  step(`Trotzdem schließen: the app ${closed ? "ended" : "still runs"}`);
  if (!closed) fail("the window didn't close");
}
