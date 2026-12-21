import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useNow } from "../model/useNow";
import { LINK_PARAMS, readObsidianLink, type LinkParams, type ObsidianAnswers } from "./obsidianLink";

/**
 * Angaben from Obsidian (`obsidianLink.ts`) on the first start: once the store knows the student is not set up yet, stores what
 * the link carries at once (the Studiengang, as its step does, and Vorname and Zielnote) and hands every answer to the screen,
 * which keeps Studienbeginn and Variante until the start completes and fills in the Benutzername. A link that arrives while the
 * screen is open (the app was running) does the same with its answers; the same link twice does nothing. A student already set
 * up never gets here (the guard sends `/einrichtung` to Heute), and nothing of theirs changes.
 */
export function useObsidianLink(onAnswers: (answers: ObsidianAnswers) => void): void {
  const params = useLocalSearchParams() as LinkParams;
  const { ready, onboarded } = useSnapshotSelector((s) => ({ ready: s.ready, onboarded: s.onboarded }), shallowEqual);
  const { today } = useNow();
  const actions = useActions();
  const handled = useRef<string | null>(null);
  // The link's own parameters, as one value: a new link changes it, a re-render doesn't.
  const key = JSON.stringify(LINK_PARAMS.map((name) => params[name] ?? null));
  const latest = useRef({ params, today, onAnswers });
  latest.current = { params, today, onAnswers };

  useEffect(() => {
    if (!ready || onboarded || handled.current === key) return;
    handled.current = key;
    const link = readObsidianLink(latest.current.params, latest.current.today);
    if (link.kind !== "answers") return;
    const { programme, firstName, targetGrade } = link.answers;
    if (programme !== undefined || firstName !== undefined || targetGrade !== undefined) {
      void actions.study.answerFirstStart({
        ...(programme !== undefined ? { programme } : {}),
        ...(firstName !== undefined ? { firstName } : {}),
        ...(targetGrade !== undefined ? { targetGrade } : {}),
      });
    }
    latest.current.onAnswers(link.answers);
  }, [ready, onboarded, key, actions]);
}
