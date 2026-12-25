/** The band behind the status bar while a design's colour reaches it: that colour, until the field's end has gone under it. */
import type { LookField } from "./lookProps";

export type Band = (LookField & { under: boolean }) | null;

/** How much of the field is still seen when the band over it takes the page's colour. */
const BAND = 24;

/** A design that says its field anew (its colour, its height) stays where it was scrolled; one that takes it back starts over. */
export const withField = (band: Band, field: LookField | null): Band =>
  field && { ...field, under: band?.under ?? false };

export const withScroll = (band: Band, from: number): Band => {
  const under = band !== null && from > band.height - BAND;
  return band === null || band.under === under ? band : { ...band, under };
};

export const bandColour = (band: Band): string | null => (band && !band.under ? band.colour : null);
