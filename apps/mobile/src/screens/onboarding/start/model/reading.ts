import type { DegreeMatch, ProgrammeId } from "@studium-autopilot/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { UniReach } from "../../../../state/connections";
import { useActions } from "../../../../state/store";

/** Whether the university answers from where the student is: known before anybody types a password. */
export type Reach = "asking" | UniReach;

/**
 * One request when the sign-in page opens (`asked`), and another only for a reason: the student comes back from the eduVPN app, or
 * asks again. Never in a loop, and never while the app just stands there.
 */
export function useReach(asked: boolean) {
  const { account } = useActions();
  const [reach, setReach] = useState<Reach>("asking");
  const [turn, setTurn] = useState(0);
  const again = useCallback(() => {
    setReach("asking");
    setTurn((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!asked) return;
    let late = false;
    // Whatever goes wrong with the question itself must not keep anybody from signing in.
    account.uniReach().then(
      (answer) => late || setReach(answer),
      () => late || setReach("open"),
    );
    return () => void (late = true);
  }, [asked, turn, account]);
  const away = useRef(false);
  useEffect(() => {
    const back = AppState.addEventListener("change", (next) => {
      if (next !== "active" || !away.current) return;
      away.current = false;
      again();
    });
    return () => back.remove();
  }, [again]);
  return { reach, again, leavesForVpn: () => void (away.current = true) };
}

/** A programme as Alma has it, one the app knows to the year of its regulations. */
export interface Enrolled {
  programme: ProgrammeId;
  parts: readonly ProgrammeId[] | undefined;
  name: string;
  semester: number | null;
}

/** What the university has said so far. */
export type Said =
  | { kind: "nothing" }
  /** The login is accepted, the degrees aren't read yet. */
  | { kind: "signed" }
  /** One for most students; two are asked which; none, and every degree the app can't name for certain, leaves it to the student. */
  | { kind: "read"; enrolled: readonly Enrolled[]; certain: boolean };

const SIGNED: Said = { kind: "signed" };

/** Only what is certain is offered, and a degree that isn't sends the student to the list: never a guess. */
export function enrolledOf(degrees: readonly DegreeMatch[]): Said {
  const enrolled = degrees.flatMap(({ prefill, subjects, semester }): Enrolled[] =>
    prefill
      ? [
          {
            ...{ programme: prefill.programme, parts: prefill.parts, semester },
            name: subjects.map((subject) => subject.name).join(" und "),
          },
        ]
      : [],
  );
  return { kind: "read", enrolled, certain: enrolled.length > 0 && enrolled.length === degrees.length };
}

/** What Alma says about the student once the login is accepted. */
export function useSaid(signed: boolean): Said {
  const { account } = useActions();
  const [said, setSaid] = useState<Said | null>(null);
  useEffect(() => {
    if (!signed) return;
    let late = false;
    account.readDegrees().then(
      (answer) => late || setSaid(enrolledOf(answer.kind === "read" ? answer.degrees : [])),
      () => late || setSaid(enrolledOf([])),
    );
    return () => void (late = true);
  }, [signed, account]);
  return said ?? (signed ? SIGNED : { kind: "nothing" });
}
