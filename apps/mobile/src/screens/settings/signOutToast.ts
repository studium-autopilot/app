/**
 * Signs out (or ends the demo) and says so: at once that it is under way (a download that stops and ILIAS's own logout can take
 * some seconds), the success only once the removal has finished, and what failed when it threw, never "Abgemeldet." for a login
 * that is still stored.
 */
export async function signOutAndSay(
  remove: () => Promise<void>,
  say: (text: string, working: boolean) => void,
  demo: boolean,
): Promise<void> {
  say(demo ? "Demo wird beendet …" : "Du wirst abgemeldet …", true);
  try {
    await remove();
  } catch {
    say(demo ? "Die Demo ließ sich nicht beenden." : "Das Abmelden hat nicht geklappt.", false);
    return;
  }
  say(demo ? "Demo beendet." : "Abgemeldet.", false);
}
