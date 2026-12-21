import { Txt, type TextTone } from "./Text";
import { useLayout } from "../tokens/useLayout";

/**
 * A page's closing line: where its facts come from or what they are not ("Quelle: S100 Folien 00", "Stand der Angaben: …",
 * "Kein offizielles Angebot …"). One look on every page, small and muted, and one left edge: where a group's label and its
 * rows' text begin, `pad` in from the page's margin (review o2: Modul and Einstellungen had it there, Lernplan, Kontakte and
 * Mensa at the margin).
 */
export function Footnote({ children, tone = "muted" }: { children: string; tone?: TextTone }) {
  const { pad } = useLayout();
  return (
    <Txt variant="small" tone={tone} style={{ paddingHorizontal: pad }}>
      {children}
    </Txt>
  );
}
