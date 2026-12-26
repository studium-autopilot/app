import { readLaunchArgs } from "../../runtime/launchArgs";

/** The first start's designs on trial (unit D2): `today` is what the app ships, the others only show with `saDesign`. */
export type StartDesign = "today" | "blatt" | "umschlag";

let read: StartDesign | null = null;

/** Read once: the launch arguments don't change while the app runs. */
export function startDesign(): StartDesign {
  if (read) return read;
  const asked = readLaunchArgs().design;
  read = asked === "blatt" || asked === "umschlag" ? asked : "today";
  return read;
}
