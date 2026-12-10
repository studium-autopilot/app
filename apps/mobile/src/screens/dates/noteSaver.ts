/**
 * A note field's saves: what was typed is saved once when the field is left, however many of its events say so (the web fires
 * blur and end-editing for one leave), and once more when the screen closes with the field still focused (back with the keyboard
 * up dropped the note).
 */
export interface NoteSaver {
  type: (text: string) => void;
  /** The note to save now (null clears it), or undefined when nothing changed since the last save. */
  flush: () => string | null | undefined;
}

export function noteSaver(stored: string): NoteSaver {
  let saved = stored.trim();
  let typed = stored;
  return {
    type: (text) => {
      typed = text;
    },
    flush: () => {
      const note = typed.trim();
      if (note === saved) return undefined;
      saved = note;
      return note || null;
    },
  };
}
