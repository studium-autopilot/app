/**
 * Links to the running app (`src/main/launch.ts`): a second start with one, as Windows starts the exe for a clicked link, ends by
 * itself and the first window opens the page. A link to approve a sign-in only asks; one no page takes, and one with a page's
 * parameter that does something by itself, leave the window where it was.
 */
import { spawnSync } from "node:child_process";

export async function checkLinks({ executablePath, here, profile, env, page, step, fail }) {
  const follow = (link) => {
    const { status, error } = spawnSync(executablePath, [here, `--sa-profile=${profile}`, link], {
      env,
      timeout: 30_000,
    });
    if (error || status !== 0) fail(`the second start with ${link}: ${error?.message ?? `exit ${status}`}`);
  };
  const path = () => page.evaluate(() => window.location.pathname);
  const opens = async (link, wanted) => {
    follow(link);
    await page.waitForFunction((to) => window.location.pathname === to, wanted, { timeout: 15_000 });
    step(`${link.slice(0, 40)} opens ${wanted}`);
  };
  await opens("studiumautopilot://termine", "/termine");
  await opens("studiumautopilot://einstellungen/daten", "/einstellungen/daten");
  for (const link of ["studiumautopilot://abgleich?code=1", "studiumautopilot://debug-ui"]) {
    follow(link);
    await page.waitForTimeout(2_000);
    if ((await path()) !== "/einstellungen/daten") fail(`${link} opened ${await path()}`);
  }
  step("links the app doesn't take leave the page as it is");
  await opens(`studiumautopilot://approve/${"Ab3_-".repeat(20)}`, "/ki-bestaetigen");
  await page.getByText("Anmeldung bestätigen").first().waitFor({ timeout: 15_000 });
  await page.getByRole("button", { name: "Zustimmen und verbinden" }).waitFor({ timeout: 15_000 });
  step("the approval's sheet asks first: the consent, before anything is sent");
}

/** A link starts the app, on a profile that is set up: its page opens over Heute. */
export async function checkLinkStart({ electron, executablePath, here, profile, query, env, step }) {
  const app = await electron.launch({
    executablePath,
    args: [here, `--sa-profile=${profile}`, `--sa-query=${query}`, "studiumautopilot://termine"],
    env,
    timeout: 60_000,
  });
  try {
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.location.pathname === "/termine", null, { timeout: 60_000 });
    step("a start by studiumautopilot://termine opens /termine");
  } finally {
    await app.close();
  }
}
