import { useEffect, useState } from "react";
import { noteStart } from "../../../../runtime/arrival";
import { holdArrival } from "../../../../runtime/startGate";
import { shallowEqual, useActions, useSnapshotSelector } from "../../../../state/store";
import { useUniLogin } from "../../../settings/UniLoginForm";
import { useSaid, type Enrolled } from "./reading";

/** The first start's answers, each stored as it is given, and what the university adds to them. */
export function useFirstStart() {
  const actions = useActions();
  const { ready, onboarded, firstName, userName } = useSnapshotSelector(
    (s) => ({
      ...{ ready: s.ready, onboarded: s.onboarded, firstName: s.study.profile.firstName ?? "" },
      userName: s.connections.uniLogin.userName,
    }),
    shallowEqual,
  );
  // Whoever closed the app between the sign-in and the last answer is signed in still.
  const [signed, setSigned] = useState(userName !== null);
  const said = useSaid(signed);
  const login = useUniLogin(() => setSigned(true), {
    degreesFirst: true,
    before: async () => {
      holdArrival(true);
      noteStart(firstName);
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
  return {
    ...{ login, said },
    enrol: ({ programme, parts }: Enrolled) =>
      void actions.study.answerFirstStart({ programme, parts: parts ? [...parts] : undefined }),
  };
}

export type FirstStart = ReturnType<typeof useFirstStart>;
