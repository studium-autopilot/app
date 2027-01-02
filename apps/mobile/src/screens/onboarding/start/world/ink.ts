import { pastLook } from "../../../../ui/charts/pure";
import { mix, ROAD, type Theme } from "../../../../ui/tokens";
import type { RoadBox } from "./roadModel";

export interface BoxInk {
  top: string;
  /** The top while it stands on the road at night: there it is lit; on its way into Heute it takes Heute's own. */
  lit: string;
  side: string;
  /** The module's edge down the left; null on boxes without one. */
  edge: string | null;
  frame: string | null;
  lead: string;
  room: string;
}

export interface KeyInk {
  top: string;
  side: string;
  /** The near edge of the top, where the light catches. */
  rim: string;
}

/** Everything the ground is painted with. A key is lit from the upper left: its top is Heute's own colour, its side a deeper shade. */
export interface WorldInk {
  night: boolean;
  sky: string;
  key: Readonly<Record<"plain" | "exam" | "today", KeyInk>>;
  onToday: string;
  shadow: string;
  /** The light today's key throws on the ground round it. */
  glow: string;
  number: string;
  name: string;
  word: string;
  change: string;
  box: (look: RoadBox["look"], colour: number, past?: boolean) => BoxInk;
}

export function worldInk(theme: Theme): WorldInk {
  const { colors, scheme } = theme;
  const dark = scheme === "dark";
  const deep = ROAD.deep[scheme];
  const side = (colour: string, share: number) => mix(deep, colour, share);
  const exam = mix(colors.bad, colors.card, dark ? 0.3 : 0.2);
  const plain = dark ? mix(ROAD.lamp, colors.card, 0.085) : colors.card;
  return {
    night: dark,
    sky: colors.bg,
    key: {
      plain: { top: plain, side: side(plain, dark ? 0.62 : 0.3), rim: dark ? mix(ROAD.lamp, plain, 0.17) : ROAD.light },
      exam: { top: exam, side: side(exam, dark ? 0.55 : 0.32), rim: mix(ROAD.light, exam, dark ? 0.16 : 0.6) },
      today: {
        top: ROAD.today[scheme],
        side: mix(ROAD.todayDeep, ROAD.today[scheme], dark ? 0.5 : 0.42),
        rim: mix(ROAD.light, ROAD.today[scheme], 0.32),
      },
    },
    onToday: ROAD.light,
    shadow: ROAD.shadow[scheme],
    glow: ROAD.today[scheme],
    number: colors.text,
    name: colors.muted,
    word: colors.faint,
    change: theme.ink(colors.warn, colors.card),
    box: (look, colour, past = false) => {
      const box = boxInk(theme, look, colour);
      if (!past) return box;
      // As Heute's week draws the days gone by: paler, and its words step back.
      const paler = pastLook(colors.card);
      return {
        ...{ top: paler.fill(box.top), lit: paler.fill(box.lit), side: paler.fill(box.side) },
        ...{ edge: box.edge && paler.edge(box.edge), frame: box.frame && paler.edge(box.frame) },
        ...{ lead: colors.muted, room: colors.muted },
      };
    },
  };
}

function boxInk(theme: Theme, look: RoadBox["look"], colour: number): BoxInk {
  const { colors, scheme } = theme;
  const dark = scheme === "dark";
  const deep = ROAD.deep[scheme];
  const side = (of: string, share: number) => mix(deep, of, share);

  const module = theme.moduleColour(colour);
  const lead = theme.leadColour(module);
  const of = (top: string, edge: string | null, frame: string | null, room = colors.muted): BoxInk => ({
    top,
    lit: dark && edge ? mix(edge, colors.card, look === "lecture" ? 0.5 : 0.3) : top,
    side: edge ? mix(deep, mix(edge, top, dark ? 0.55 : 0.6), dark ? 0.42 : 0.16) : side(top, 0.3),
    edge,
    frame,
    lead,
    room,
  });
  const solid = ({ top, ink }: { top: string; ink: string }): BoxInk => ({
    ...{ top, lit: top, side: side(top, dark ? 0.5 : 0.34), edge: null, frame: null, lead: ink, room: ink },
  });
  if (look === "lecture") return of(theme.tint(module, "lecture"), module, null, theme.roomColour(true));
  if (look === "outlined") return of(theme.tint(module, "outlined"), module, theme.edgeColour(module));
  if (look === "change") return of(theme.tint(colors.warn, "exception"), colors.warn, null, theme.roomColour(false));
  if (look === "quiet") return of(colors.surface2, colors.faint, null);
  if (look === "due") return solid(ROAD.due[scheme]);
  if (look === "exam") return solid(ROAD.exam[scheme]);
  // A place kept free: hardly more than its outline, so that what comes there is seen to come.
  if (look === "empty")
    return {
      ...of(dark ? mix(ROAD.lamp, colors.card, 0.06) : mix(colors.card, colors.bg, 0.55), null, colors.faint),
      lead: colors.muted,
    };
  // Not yet decided: in its own colour already, but only sketched in.
  if (look === "maybe") {
    const pale = mix(theme.tint(module, "lecture"), colors.card, 0.4);
    const box = of(pale, module, theme.edgeColour(module));
    return dark ? { ...box, lit: mix(module, colors.card, 0.2) } : box;
  }
  if (look === "later") return of(colors.card, null, colors.faint);
  return of(colors.surface2, null, null);
}
