/**
 * Signs out (or ends the demo) and then says so: the success only once the removal has finished, and what failed when it threw,
 * never "Abgemeldet." for a login that is still stored.
 */
export async function signOutAndSay(
  remove: () => Promise<void>,
  say: (text: string) => void,
  demo: boolean,
): Promise<void> {
  try {
    await remove();
  } catch {
    say(demo ? "Die Demo ließ sich nicht beenden." : "Das Abmelden hat nicht geklappt.");
    return;
  }
  say(demo ? "Demo beendet." : "Abgemeldet.");
}
