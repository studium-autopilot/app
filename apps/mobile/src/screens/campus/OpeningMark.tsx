import { StatusMark, type RowState, type StatusMarkProps } from "../../ui";
import type { OpeningStatus } from "./openingStatus";

const EMPHASIS: Readonly<Record<OpeningStatus["state"], StatusMarkProps["emphasis"]>> = {
  now: "now",
  today: "soon",
  later: "later",
};

/** When an office or a building is open, at the end of its row's title line; a receiver marks hours on the phone. */
export function OpeningMark({ status }: { status: OpeningStatus }) {
  return (
    <StatusMark text={status.text} emphasis={EMPHASIS[status.state]} symbol={status.phone ? "phone" : undefined} />
  );
}

/** The same as a word of the row's meta line, for the accessibility text sizes, where the title needs its line. */
export function statusWord({ state, spoken }: OpeningStatus): RowState {
  return { label: spoken, tone: state === "now" ? "good" : state === "today" ? "ink" : "neutral" };
}
