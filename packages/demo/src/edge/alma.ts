/**
 * The edge case's Alma changes in the shown week, beside the normal demo's cancelled B180 and moved E230 lecture: revision 1
 * leaves out S220's Thursday lecture (EXDATE) and revision 2 lists it again ("findet statt"), revision 2 moves E210's Tuesday
 * lecture to another room and time ("Raum und Zeit geändert") and adds a Thursday date to E210's exercise ("neuer Termin"). The
 * first refresh, which publishes revision 2, finds them as changes, as it finds the normal two (docs/demo.md › Edge case).
 */
import type { AlmaException } from "../alma/timetable";

export const EDGE_EXCEPTIONS: readonly AlmaException[] = [
  { uid: "s220-v", revision: 1, kind: "cancelled" },
  { uid: "e210-v", revision: 2, kind: "moved", startMinute: 960, endMinute: 1080, room: "Brechtbau, Raum 037" },
  {
    uid: "e210-u",
    revision: 2,
    kind: "added",
    weekday: 4,
    startMinute: 840,
    endMinute: 960,
    room: "Neue Aula, Hörsaal 10",
  },
];
