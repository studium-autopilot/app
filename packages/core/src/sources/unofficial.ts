/**
 * The cohort's unofficial word on a session (central `inoffiziell`, `Session.unofficial`). It sits beside the session's official
 * fields and never replaces them, so the merge, the changes between reads and the notifications only ever see the official
 * timetable; the screens show both, the unofficial word marked.
 */
import type { Session, UnofficialHint } from "../events/types";
import { titleKey } from "../text";
import { roomName } from "./roomName";

/**
 * What of `said` differs from `session`: each field only where it says something else, the times only where they still give a
 * slot (a start after the end says nothing usable). A session the source cancelled takes none: that it doesn't run is official.
 */
export function unofficialHint(said: UnofficialHint, session: Session): UnofficialHint | undefined {
  if (session.status === "cancelled") return undefined;
  const start = said.startMinute ?? session.startMinute;
  const end = said.endMinute ?? session.endMinute;
  const times = end > start;
  const hint: UnofficialHint = {
    ...(said.cancelled ? { cancelled: true as const } : {}),
    ...(said.room !== undefined && !sameRoom(said.room, session.room) ? { room: said.room } : {}),
    ...(times && said.startMinute !== undefined && said.startMinute !== session.startMinute
      ? { startMinute: said.startMinute }
      : {}),
    ...(times && said.endMinute !== undefined && said.endMinute !== session.endMinute
      ? { endMinute: said.endMinute }
      : {}),
  };
  return Object.keys(hint).length ? hint : undefined;
}

const sameRoom = (a: string, b: string | undefined) =>
  b !== undefined && titleKey(roomName(a)) === titleKey(roomName(b));
