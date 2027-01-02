/** First-start welcome & relay IPC boundary verification for apps/desktop/scripts/smoke.mjs. */
import { _electron as electron } from "@playwright/test";

export async function checkFirstStartAndRelay({ executablePath, here, firstStartProfile, env, step, fail }) {
  const app = await electron.launch({
    executablePath,
    args: [here, `--sa-profile=${firstStartProfile}`, "--sa-query=?saDate=2026-11-16"],
    env,
    timeout: 60_000,
  });
  try {
    const first = await app.firstWindow();
    first.on("pageerror", (error) => console.error(`page error: ${error.message}`));
    await first.waitForSelector("html[data-sa-ready]", { state: "attached", timeout: 120_000 });
    const relay = await first.evaluate(async () => ({
      calls: Object.keys(window.studiumDesktop?.relay ?? {})
        .sort()
        .join(","),
      secret: await window.studiumDesktop.secrets.get("relay.space").then(
        () => "read",
        (error) => `refused: ${error.message}`,
      ),
    }));
    step(`page relay ${JSON.stringify(relay)}`);
    if (
      relay.calls !==
      "availability,cleanUp,create,deleteSpace,deletionsWaiting,full,issueCode,join,leave,list,live,members,onLive,onQuitting,onSyncRequest,read,remove,write"
    ) {
      fail("the bridge's relay calls");
    }
    if (!relay.secret.includes("main process")) fail("the page read a relay secret");
    // The welcome offers to join the student's other devices, and the sheet says all of the consent before its button.
    await first.getByRole("button", { name: "Los geht’s" }).waitFor({ timeout: 60_000 });
    const joinOffered = await first
      .getByRole("button", { name: "Ich nutze die App schon auf einem anderen Gerät" })
      .count();
    step(`the welcome ${joinOffered ? "offers" : "doesn't offer"} "Ich nutze die App schon auf einem anderen Gerät"`);
    if (joinOffered !== 1) fail("the welcome doesn't offer to join the student's other devices");
    await first.getByRole("button", { name: "Ich nutze die App schon auf einem anderen Gerät" }).click();
    await first.getByText("Den Code zeigt dein anderes Gerät").waitFor({ timeout: 30_000 });
    await first.getByText("nach 14 Tagen ohne Änderung").waitFor({ timeout: 30_000 });
    if (await first.getByRole("button", { name: "Zustimmen und verbinden" }).isEnabled())
      fail("the sheet joins without a code");
    console.log("smoke: ok");
  } finally {
    await app.close();
  }
}
