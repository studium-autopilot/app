import type { Step } from "../world/shots";

/** Where the student is in the first start, and what was said on the way. */
export interface Flow {
  step: Step;
  /** The pages one came by, for the way back. */
  trail: readonly Step[];
  /** The university said it; else the student chose by hand. */
  told: boolean;
  /** The programme's name as the next page's title. */
  title: string;
  /** The semester today, as the student stands in it; null while it isn't known. */
  semester: number | null;
  /** The semester whose road lies in the middle; the others lie beside it. */
  first: number;
  /** The Variante has been said. */
  tracked: boolean;
}

export type FlowEvent =
  | { kind: "go"; to: Step }
  | { kind: "back" }
  /** Alma said it. */
  | { kind: "told"; title: string; semester: number | null }
  /** The student picked it from the list. */
  | { kind: "picked"; title: string }
  | { kind: "semester"; semester: number }
  | { kind: "tracked" }
  | { kind: "finished" };

export const BEGIN: Flow = {
  ...{ step: "start", trail: [], told: false, title: "" },
  ...{ semester: null, first: 1, tracked: false },
};

export function flowAfter(flow: Flow, event: FlowEvent): Flow {
  switch (event.kind) {
    case "go":
      return event.to === flow.step ? flow : { ...flow, step: event.to, trail: [...flow.trail, flow.step] };
    case "back": {
      const last = flow.trail[flow.trail.length - 1];
      return last ? { ...flow, step: last, trail: flow.trail.slice(0, -1) } : flow;
    }
    case "told":
      return {
        ...{ step: "semester", trail: [], told: true, title: event.title },
        ...{ semester: event.semester, first: event.semester ?? 1, tracked: false },
      };
    case "picked":
      // Who corrects the programme keeps the semester: the university named it, or the student has just said it.
      return {
        ...flow,
        ...{ step: "semester", trail: [...flow.trail, flow.step], title: event.title },
        ...{ first: flow.semester ?? 1, tracked: false },
      };
    case "semester": {
      if (event.semester < 1 || event.semester === flow.semester) return flow;
      return { ...flow, semester: event.semester, first: flow.semester === null ? event.semester : flow.first };
    }
    case "tracked":
      return { ...flow, tracked: true };
    case "finished":
      return { ...flow, step: "week", trail: [] };
  }
}
