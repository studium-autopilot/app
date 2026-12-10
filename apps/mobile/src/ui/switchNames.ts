/**
 * The names of a row that toggles and the switch in it (`SwitchRow`, a `SettingRow` with a toggle). On iOS and Android the row is
 * the one element a screen reader reads, named by its text: neither gets a name of its own, which TalkBack would read a second
 * time. The web build (the Windows app) makes the switch a checkbox of its own that Tab reaches: it takes the row's title, and
 * the row is named by its own text, or it would take the switch's name too ("Uhrzeit Uhrzeit").
 */
export function switchNames(web: boolean, title: string, detail?: string): { row?: string; switch?: string } {
  return web ? { row: [title, detail].filter(Boolean).join(" "), switch: title } : {};
}
