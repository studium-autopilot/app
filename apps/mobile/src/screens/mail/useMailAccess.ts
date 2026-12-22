import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import type { MailAccess } from "../../services/mail";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { followMailbox } from "./mailSession";

/**
 * The mailbox for a Postfach page, asked for again whenever the page comes into view (the login may have changed meanwhile).
 * Null until the answer is there. The connection stays across the background: the mailbox checks an idle one with NOOP before
 * it uses it, and closing it here would make a quick return wait out the 30 s between two connections.
 */
export function useMailAccess(): MailAccess | null {
  const actions = useActions();
  // A new login, a refused one or the demo's end changes the snapshot; the access follows it, and every return to the page.
  const { login, demo } = useSnapshotSelector((s) => ({ login: s.connections.uniLogin, demo: s.demo }), shallowEqual);
  const loginKey = `${demo}:${login.stored}:${login.userName ?? ""}:${login.state}`;
  const [focus, setFocus] = useState(0);
  useFocusEffect(useCallback(() => setFocus((n) => n + 1), []));
  const [access, setAccess] = useState<MailAccess | null>(null);
  useEffect(() => {
    let current = true;
    void actions.mail.mailAccess().then((next) => {
      if (!current) return;
      followMailbox(next.kind === "ready" ? next.mailbox : null);
      setAccess(next);
    });
    return () => {
      current = false;
    };
  }, [actions, loginKey, focus]);
  return access;
}
