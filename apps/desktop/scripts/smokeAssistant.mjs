/**
 * Linking an AI assistant as far as it goes without a server: choosing one and reading the consent sends nothing, agreeing asks for
 * a challenge that names the proof of work's gate, and the server's "no free link left today" ends in its sentence. The main process's
 * `fetch` is replaced from here, so nothing leaves the PC and the app needs no way to another address.
 */
export async function checkAssistant({ app, page, query, step, fail }) {
  await app.evaluate(() => {
    const real = globalThis.fetch;
    globalThis.saConnectorAsked = [];
    globalThis.fetch = async (url, init) => {
      if (!String(url).startsWith("https://mcp.studium-autopilot.de/")) return real(url, init);
      globalThis.saConnectorAsked.push(`${init.method} ${url} ${init.body}`);
      const answer = new Response('{"error":"open_links_today"}', { status: 503 });
      return Object.defineProperty(answer, "url", { value: String(url) });
    };
  });
  const asked = () => app.evaluate(() => globalThis.saConnectorAsked);
  await page.evaluate((search) => window.location.assign(`/${search}`), `${query}&saRoute=/ki-assistent`);
  await page.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
  await page
    .getByRole("button", { name: /^Claude/ })
    .first()
    .click();
  const agree = page.getByRole("button", { name: "Zustimmen und verbinden" });
  await agree.waitFor({ timeout: 30_000 });
  if ((await asked()).length !== 0) fail(`sent before the consent: ${(await asked()).join(", ")}`);
  await agree.click();
  await page
    .getByText("Für heute sind alle Verbindungen von Geräten wie diesem vergeben.")
    .waitFor({ timeout: 30_000 });
  const sent = await asked();
  step(`KI-Assistent: nothing before the consent, then ${sent.join(", ")}, and the refusal's sentence`);
  if (sent.join() !== 'POST https://mcp.studium-autopilot.de/v1/link/challenge {"kind":"open"}')
    fail("what linking an assistant sent");
}
