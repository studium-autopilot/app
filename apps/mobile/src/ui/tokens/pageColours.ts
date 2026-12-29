/**
 * The colours of a page the student's assistant made (`screens/boards`), all from its one hue, a module colour: the field atop the
 * page with its white words, the marks and bars, the soft tints. Worked out so that every word stands 4.5:1 on what it lies on in
 * all four looks (`pageColours.test.ts`), whichever hue the assistant or the student picked.
 */
import { atLuminance, luminance, mix } from "./colour";
import { ink, moduleColour, PALETTES, schemeOf, tint, type Look } from "./theme";

export interface PageColours {
  /** Marks, bars and lines on the card. */
  mark: string;
  /** Words on the card. */
  text: string;
  /** The page's field and its one main button: the hue as deep as carries white words, the quieter ones too. */
  field: string;
  onField: string;
  onFieldMuted: string;
  /** A bar's track and what is still open, on the field. */
  fieldTrack: string;
  /** A chosen chip, a row's disc: the hue thinned over the card, and words on it. */
  soft: string;
  onSoft: string;
}

/** White stands 6:1 on it, which leaves `onFieldMuted` its 4.5:1. */
const FIELD_LUMINANCE = { light: 0.115, dark: 0.1 } as const;
const MUTED_SHARE = 0.84;
const TRACK_SHARE = 0.26;

/** `hue`: a module colour's index, 1–6 (`moduleColour`). */
export function pageColours(look: Look, hue: number): PageColours {
  const colour = moduleColour(look, hue);
  const { card, onAccent: white } = PALETTES[look];
  const field = atLuminance(colour, Math.min(luminance(colour), FIELD_LUMINANCE[schemeOf(look)]));
  const soft = tint(look, colour, "chip", card);
  return {
    mark: colour,
    text: ink(look, colour, card),
    field,
    onField: white,
    onFieldMuted: mix(white, field, MUTED_SHARE),
    fieldTrack: mix(white, field, TRACK_SHARE),
    soft,
    onSoft: ink(look, colour, soft),
  };
}
