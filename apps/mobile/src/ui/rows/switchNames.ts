/**
 * The names of a row that toggles and the switch in it (`SwitchRow`, a `SettingRow` with a toggle). On iOS and Android the row is
 * the one element a screen reader reads, named by its text: neither gets a name of its own, which TalkBack would read a second
 * time. The web build (the Windows app) makes the switch a checkbox of its own that Tab reaches: it takes the row's title, and
 * the row is named by its own text, or it would take the switch's name too ("Uhrzeit Uhrzeit"). `of` is what the switch is for
 * where a page has several of one title ("Erledigt" per subject): said after the title everywhere, as the row's text lacks it.
 */
export function switchNames(
  web: boolean,
  title: string,
  detail?: string,
  of?: string,
): { row?: string; switch?: string } {
  const name = of ? `${title}, ${of}` : title;
  const row = [name, detail].filter(Boolean).join(of ? ", " : " ");
  return web ? { row, switch: name } : of ? { row } : {};
}
