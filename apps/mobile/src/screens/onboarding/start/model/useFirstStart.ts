import {
  headedDegree,
  isOtherProgramme,
  nextSemester,
  OTHER_PROGRAMME,
  partSlot,
  partsOfPick,
  poOfFamily,
  programmeOf,
  semesterOfDate,
  withPart,
  type IsoDate,
  type ProgrammeFamily,
  type ProgrammeId,
  type SemesterName,
} from "@studium-autopilot/core";
import { useEffect, useState } from "react";
import { noteStart } from "../../../../runtime/arrival";
import { holdArrival } from "../../../../runtime/startGate";
import { shallowEqual, useActions, useSnapshotSelector } from "../../../../state/store";
import { useNow } from "../../../model/useNow";
import { defaultStudyStart, partInSlot } from "../../../settings/profileChoices";
import { useUniLogin } from "../../../settings/UniLoginForm";
import { useSaid, type Enrolled } from "./reading";

/** The semester the student began in, who is in their `n`th today; as most begin while that isn't said. */
export const startOf = (today: IsoDate, n: number | null): SemesterName =>
  n === null ? defaultStudyStart(today) : nextSemester(semesterOfDate(today), 1 - n);

/** The first start's answers, each stored as it is given, and what the university adds to them. */
export function useFirstStart() {
  const actions = useActions();
  const { today } = useNow();
  const { ready, onboarded, profile, userName } = useSnapshotSelector(
    (s) => ({
      ...{ ready: s.ready, onboarded: s.onboarded, profile: s.study.profile },
      userName: s.connections.uniLogin.userName,
    }),
    shallowEqual,
  );
  // Whoever closed the app between the sign-in and the last answer is signed in still.
  const [signed, setSigned] = useState(userName !== null);
  const [missing, setMissing] = useState<string | null>(null);
  const said = useSaid(signed);
  const login = useUniLogin(() => setSigned(true), {
    degreesFirst: true,
    before: async () => {
      holdArrival(true);
      noteStart(profile.firstName ?? "");
    },
  });
  const refused = login.form.problem !== null;
  useEffect(() => {
    if (refused) holdArrival(false);
  }, [refused]);
  useEffect(() => {
    // The published lectures: the student's week is made of them before the first documents are there.
    if (ready && !onboarded) void actions.account.refresh("central");
  }, [actions, ready, onboarded]);
  const store = (programme: ProgrammeId, parts: readonly ProgrammeId[] | undefined) =>
    void actions.study.answerFirstStart({ programme, parts });
  const degree = headedDegree(profile);
  return {
    ...{ login, said, degree, missing: isOtherProgramme(profile) ? missing : null },
    /** What the university says, regulations included. */
    enrol: ({ programme, parts }: Enrolled) => store(programme, parts),
    /** True where it is one of a degree's two subjects, and the other is to be asked. */
    pickProgramme: (family: ProgrammeFamily, semester: number | null): boolean => {
      const current = programmeOf(profile);
      const po = poOfFamily(family, current, startOf(today, semester), today);
      store(po, partsOfPick(profile, po));
      const headed = headedDegree({ programme: po });
      return headed !== null && partSlot(headed.frame) !== null;
    },
    /** The other subject, or none for one the app doesn't have. */
    pickPart: (family: ProgrammeFamily | null, semester: number | null) => {
      if (!degree || profile.programme === undefined) return;
      const part = family ? poOfFamily(family, partInSlot(degree) ?? "", startOf(today, semester), today) : null;
      store(profile.programme, withPart(degree, part));
    },
    /** A programme the app doesn't have. Asked for only once the student is through: until then they may pick another. */
    nameMissing: (name: string) => {
      setMissing(name);
      store(OTHER_PROGRAMME, undefined);
    },
  };
}

export type FirstStart = ReturnType<typeof useFirstStart>;
