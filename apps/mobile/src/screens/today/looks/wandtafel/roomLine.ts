import type { Door } from "../dayTypes";
import { doorShort } from "../door";

/** "Kupferbau, HS 21" */
export function roomLine(door: Door | null): string | null {
  return door ? [door.building, doorShort(door)].filter(Boolean).join(", ") : null;
}
