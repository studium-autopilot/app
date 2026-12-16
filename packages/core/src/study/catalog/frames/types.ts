/**
 * A frame: the framework ordinance of a degree made of parts (docs/study-model.md › Degrees made of parts). It says which parts a
 * degree has, which of them may carry the thesis, and how the parts' grades make the Gesamtnote. Every value with its source.
 */
import type { RuleSource, Sourced } from "../../regulations/types";
import type { PartRole } from "../../rules/types";

/**
 * `count` parts of a role. `accepts`: other frames whose parts of this role may fill it too, where the ordinance says so (an older
 * Fachbereich's Hauptfach with a KRPO 2021 Nebenfach), or `"any"` frame's where it restricts them by subject alone (KRPO 2021
 * § 3 (1): a Hauptfach takes the Nebenfächer of every frame but those of its negative list and of its own Fachgebiet); the
 * degree's grade and thesis stay this frame's.
 */
export interface Slot {
  role: PartRole;
  count: number;
  accepts?: readonly string[] | "any";
}

export interface Frame {
  /** The id part catalogs name (`krpo2021`). */
  id: string;
  /** As students cite the ordinance ("KRPO 2021"). */
  name: string;
  /**
   * The parts of a degree, in the order the picker asks for them and the profile keeps them; the first is the profile's
   * programme. The Bildungswissenschaften, with a single catalog per frame, are filled without asking.
   */
  slots: Sourced & { roles: readonly Slot[] };
  /**
   * The roles whose part may carry the thesis, exactly one part carrying it. `weight`: the thesis's own share of the Gesamtnote
   * (Lehramt), so the part's grade groups leave its block out; null where it counts inside its part's grade (KRPO).
   */
  thesis: Sourced & { roles: readonly PartRole[]; weight: number | null };
  /**
   * The Gesamtnote from the parts' grades: per role its weight, or `ects` for the part's ECTS (KRPO: Hauptfach and Nebenfach by
   * CP); a role without a weight doesn't count. `unweighed`: ECTS of a part that its `ects` weight leaves out, by the part's
   * total (KRPO: the 21 or 24 CP of überfachliche Kompetenzen inside the Hauptfach). `decimals` kept, the rest cut where `cut`.
   */
  grade: Sourced & {
    weights: Readonly<Partial<Record<PartRole, number | "ects">>>;
    unweighed?: { role: PartRole; ects: readonly { partEcts: number; ects: number }[] };
    decimals: number;
    cut: true | null;
    wording: string;
  };
  /** Zusatzleistungen for the whole degree where the frame caps them together; absent: each part's own. */
  additional?: Sourced & { maxEcts: number; wording?: string };
  /** No two parts share a Fachgebiet, and a part's `excludes` rule out more: where the frame says so. */
  combination: { sources: readonly RuleSource[] };
}
