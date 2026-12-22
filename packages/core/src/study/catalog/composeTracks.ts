/**
 * The tracks of a degree made of parts: one track per part, joined, only where the frame allows the combination. Exactly one part
 * carries the thesis, of a role the frame lets carry it; none only while a part that could carry it is missing (the thesis may be
 * written there). The id joins the tracks of the parts that have more than one, so a part with a single track, added later (the
 * Bildungswissenschaften once bundled), changes no stored choice, and a degree whose only choice is one part's reads that part's
 * own track id, as an older app reads it.
 */
import type { PartRole, ProgrammeCatalog, TrackId } from "../rules/types";
import type { Frame } from "./frames/types";
import { forTrack } from "./lookup";

export interface ComposedTrack {
  id: TrackId;
  name: string;
  /** Each part's own track, in part order. */
  tracks: readonly TrackId[];
  /** The part that carries the thesis; null while it may be in a missing part. */
  thesisPart: number | null;
}

const carries = (catalog: ProgrammeCatalog, track: TrackId) => forTrack(catalog.rules, track).thesis !== undefined;

function product(parts: readonly ProgrammeCatalog[]): TrackId[][] {
  return parts.reduce<TrackId[][]>(
    (combos, part) => combos.flatMap((combo) => part.tracks.map((track) => [...combo, track.id])),
    [[]],
  );
}

/** The composed tracks, the one to use while the student hasn't chosen first: the thesis in the earliest part that can carry it. */
export function composedTracks(
  frame: Frame,
  parts: readonly ProgrammeCatalog[],
  missing: readonly PartRole[],
): ComposedTrack[] {
  const roles = frame.thesis.roles;
  const elsewhere = missing.some((role) => roles.includes(role));
  const choices = parts.map((part) => part.tracks.length > 1);
  const all = product(parts).map((tracks, order) => {
    const carriers = tracks.flatMap((track, index) => (parts[index] && carries(parts[index], track) ? [index] : []));
    const [first] = carriers;
    const allowed =
      carriers.length === 1
        ? roles.includes(parts[first as number]?.part?.role as PartRole)
        : carriers.length === 0 && (elsewhere || roles.length === 0);
    const off = tracks.filter((track, index) => index !== first && track !== parts[index]?.undecidedTrack).length;
    return { tracks, thesisPart: first ?? null, carriers: carriers.length, allowed, order, off };
  });
  // Never none: a degree whose parts' data allow no combination avoids double-thesis combos (prefer 0-carrier, then 1-carrier), and the tests catch it for bundled ones.
  const fallback = all.find((combo) => combo.carriers === 0) ?? all.find((combo) => combo.carriers === 1) ?? all[0];
  const allowed = all.some((combo) => combo.allowed)
    ? all.filter((combo) => combo.allowed)
    : fallback
      ? [fallback]
      : [];
  return allowed
    .sort((a, b) => (a.thesisPart ?? Infinity) - (b.thesisPart ?? Infinity) || a.off - b.off || a.order - b.order)
    .map(({ tracks, thesisPart }) => {
      const chosen = tracks.filter((_, index) => choices[index]);
      return {
        id: chosen.length > 0 ? chosen.join("+") : (tracks[0] as TrackId),
        name: trackName(parts, tracks, thesisPart, choices),
        tracks,
        thesisPart,
      };
    });
}

/**
 * The names of the parts' tracks where a part has a choice, a part's single track without the thesis left out where another part
 * carries it: "Bachelorarbeit in Englisch", as the Lehramt subjects name their thesis tracks. Parts with multiple non-thesis
 * specialization tracks keep their name. A degree without a choice: its first part's.
 */
function trackName(
  parts: readonly ProgrammeCatalog[],
  tracks: readonly TrackId[],
  thesisPart: number | null,
  choices: readonly boolean[],
): string {
  const names = tracks.flatMap((track, index) => {
    const part = parts[index];
    if (!part || !choices[index]) return [];
    const nonThesisCount = part.tracks.filter((t) => !carries(part, t.id)).length;
    if (
      thesisPart !== null &&
      index !== thesisPart &&
      !carries(part, track) &&
      nonThesisCount === 1 &&
      part.tracks.some((t) => carries(part, t.id))
    )
      return [];
    return [part.tracks.find((t) => t.id === track)?.name ?? track];
  });
  const first = parts[0];
  return names.length > 0 ? names.join(" · ") : (first?.tracks.find((t) => t.id === tracks[0])?.name ?? "");
}
