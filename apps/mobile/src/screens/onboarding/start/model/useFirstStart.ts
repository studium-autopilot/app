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
  type TrackChoice,
} from "@studium-autopilot/core";
import { useEffect, useRef, useState } from "react";
import { noteStart } from "../../../../runtime/arrival";
import { holdArrival } from "../../../../runtime/startGate";
import { shallowEqual, useActions, useSnapshotSelector, type AnsweredTrack } from "../../../../state/store";
import { useNow } from "../../../model/useNow";
import { defaultStudyStart, partInSlot } from "../../../settings/profileChoices";
import { useUniLogin } from "../../../settings/UniLoginForm";
import { heldTrack } from "../../heldTrack";
import { buildPoPicks } from "../../OnboardingProgrammeSteps";
import { useSaid, type Enrolled } from "./reading";

/** The semester the student began in, who is in their `n`th today; as most begin while that isn't said. */
export const startOf = (today: IsoDate, n: number | null): SemesterName =>
  n === null ? defaultStudyStart(today) : nextSemester(semesterOfDate(today), 1 - n);

/** The first start's answers, each stored as it is given, and what the university adds to them. */
export function useFirstStart() {
  const actions = useActions();
  const { today } = useNow();
  const { ready, onboarded, profile, catalog, userName } = useSnapshotSelector(
    (s) => ({
      ...{ ready: s.ready, onboarded: s.onboarded, profile: s.study.profile, catalog: s.study.catalog },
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
  const other = isOtherProgramme(profile);
  const degree = other ? null : headedDegree(profile);
  // A Variante belongs to its catalog: one said for another programme is no answer here.
  const [picked, setPicked] = useState<AnsweredTrack | null>(null);
  const track = heldTrack(catalog.id, picked);
  const finishing = useRef(false);
  return {
    ...{ login, said, degree, other, catalog, track },
    /** The demo's sign-in has answered it: its student is set up, and nothing said here would change them. */
    settled: onboarded ? profile.track : null,
    /** The year of the regulations. */
    po: other ? null : Number(/-po(\d{4})$/.exec(programmeOf(profile))?.[1]) || null,
    pickTrack: (id: TrackChoice) => setPicked({ id, of: catalog.id }),
    /** The regulations, where the study start leaves more than one way: the one most have under it is set already. */
    poPicks: (semester: number | null) =>
      semester === null
        ? []
        : buildPoPicks({
            ...{ programmeId: programmeOf(profile), partnerId: degree ? partInSlot(degree) : undefined, other, today },
            studyStart: startOf(today, semester),
            onHead: (po) => store(po, partsOfPick(profile, po)),
            onPartner: (po) => degree && store(programmeOf(profile), withPart(degree, po)),
          }),
    /** The regulations follow the study start, unless the university or the student named them. */
    followSemester: (from: number | null, to: number) =>
      void actions.study.followFirstStart(startOf(today, from), startOf(today, to)),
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
    /** The last answer is given: the student is set up. */
    finish: (semester: number) => {
      if (finishing.current) return;
      finishing.current = true;
      // The demo's sign-in has set it up already: its start is over, and only the question stood before the arrival.
      if (!onboarded) noteStart(profile.firstName ?? "");
      const only = catalog.tracks.length === 1 ? catalog.tracks[0]?.id : undefined;
      const id = track ?? only ?? "open";
      const answer = id === "open" ? "open" : { id, of: catalog.id };
      void actions.study
        .completeOnboarding({ studyStart: startOf(today, semester), track: answer })
        .then(() => (other && missing ? actions.study.askForProgramme(missing) : undefined))
        .finally(() => {
          finishing.current = false;
          holdArrival(false);
        });
    },
  };
}

export type FirstStart = ReturnType<typeof useFirstStart>;
