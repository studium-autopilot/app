import type { Step } from "../world/shots";

/** A page of the first start. Three of them are lists, which are one place on the ground: the programmes, the second subject, and every programme of the university. */
export type Page = Step | "part" | "missing";

/** The place on the ground a page stands over. */
export const stepOf = (page: Page): Step => (page === "part" || page === "missing" ? "programme" : page);

/** Where the student is in the first start, and what was said on the way. */
export interface Flow {
  page: Page;
  /** The pages one came by, for the way back. */
  trail: readonly Page[];
  /** The university said it; else the student chose by hand. */
  told: boolean;
  /** The programme's name as the next page's title, and its first subject's alone. */
  title: string;
  head: string;
  /** The semester today, as the student stands in it; null while it isn't known. */
  semester: number | null;
  /** The semester whose road lies in the middle; the others lie beside it. */
  first: number;
  /** The Variante has been said. */
  tracked: boolean;
}

export type FlowEvent =
  | { kind: "go"; to: Page }
  | { kind: "back" }
  /** Alma said it. */
  | { kind: "told"; title: string; semester: number | null }
  /** Signed in, but Alma didn't say it for certain: the student does, and there is no way back to a sign-in that is done. */
  | { kind: "unsure" }
  /** The student picked it from a list. `parts`: it is one of two subjects, and the other is asked next. */
  | { kind: "picked"; title: string; parts: boolean }
  /** The other subject; null for one the app doesn't have. */
  | { kind: "parted"; title: string | null }
  | { kind: "semester"; semester: number }
  | { kind: "tracked" }
  | { kind: "finished" };

export const BEGIN: Flow = {
  ...{ page: "start", trail: [], told: false, title: "", head: "" },
  ...{ semester: null, first: 1, tracked: false },
};

const onTo = (flow: Flow, page: Page): Pick<Flow, "page" | "trail"> => ({ page, trail: [...flow.trail, flow.page] });

export function flowAfter(flow: Flow, event: FlowEvent): Flow {
  switch (event.kind) {
    case "go":
      return event.to === flow.page ? flow : { ...flow, ...onTo(flow, event.to) };
    case "back": {
      const last = flow.trail[flow.trail.length - 1];
      return last ? { ...flow, page: last, trail: flow.trail.slice(0, -1) } : flow;
    }
    case "told":
      return {
        ...{ page: "semester", trail: [], told: true, title: event.title, head: event.title },
        ...{ semester: event.semester, first: event.semester ?? 1, tracked: false },
      };
    case "unsure":
      return { ...flow, page: "programme", trail: [] };
    case "picked":
      return {
        ...{ ...flow, ...onTo(flow, event.parts ? "part" : "semester"), title: event.title, head: event.title },
        // Who corrects the programme keeps the semester: the university named it, or the student has just said it.
        ...{ first: flow.semester ?? 1, tracked: false },
      };
    case "parted":
      return {
        ...{ ...flow, ...onTo(flow, "semester") },
        title: event.title === null ? flow.head : `${flow.head} und ${event.title}`,
      };
    case "semester": {
      if (event.semester < 1 || event.semester === flow.semester) return flow;
      return { ...flow, semester: event.semester, first: flow.semester === null ? event.semester : flow.first };
    }
    case "tracked":
      return { ...flow, tracked: true };
    case "finished":
      return { ...flow, page: "week", trail: [] };
  }
}
