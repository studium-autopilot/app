/**
 * Titles, descriptions and headings in ILIAS can carry a course join password ("Statistik (Passwort: Igel42)"). The readers cut it
 * before anything is stored, shown or turned into a name. Text without a password marker stays exactly as ILIAS wrote it, so a
 * stored title never changes through normalisation alone.
 */
import { mayContainPassword, withoutPassword } from "@studium-autopilot/core";

export function passwordFree(text: string): string {
  return mayContainPassword(text) ? withoutPassword(text) : text;
}
