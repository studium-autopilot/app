import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import { setupToResume } from "../../state/assistantSetup";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { Button, Poster, useReduceMotion } from "../../ui";
import { useNow } from "../model/useNow";
import { choiceNamed, GUIDES } from "../settings/assistantGuide";
import { PlanRings } from "./PlanRings";
import { ringsLocked } from "./ringModel";
import { unlockLabel } from "./planSetupOfferModel";
import { useHandoff } from "./useHandoff";

/** How long the lock turns before the assistant takes the screen: long enough to see it open. */
const OPENS_MS = 700;

/**
 * The Lernplan opened for the first time: a lock made of the student's own modules, one sentence and one button that opens it with
 * their assistant (Philip, 29.12.: it should feel like unlocking something, not like reading). With an assistant connected its chat
 * opens with the task, without one the guide connects one and goes on from there. `onSelf`, the bars (`PlanSetup`), is the page's
 * quietest line, but it is there, it says what it does and it asks nothing back: agreeing to send one's data only counts where
 * saying no is as possible. A device that can't connect an assistant never sees this page.
 */
export function PlanSetupOffer({ onSelf }: { onSelf: () => void }) {
  const { plan, connector } = useSnapshotSelector((s) => ({ plan: s.plan, connector: s.connector }), shallowEqual);
  const { ms } = useNow();
  const { linked, begin } = useHandoff();
  const reduce = useReduceMotion();
  const [open, setOpen] = useState(false);
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modules = useMemo(() => ringsLocked(plan), [plan]);
  useEffect(
    () => () => {
      if (opening.current) clearTimeout(opening.current);
    },
    [],
  );
  const begun = choiceNamed(setupToResume(connector, ms)?.choice ?? "");
  const unlock = () => {
    if (opening.current) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setOpen(true);
    opening.current = setTimeout(
      () => {
        opening.current = null;
        begin();
        // Locked again for a student who comes back without having gone through with it.
        setOpen(false);
      },
      reduce ? 0 : OPENS_MS,
    );
  };
  return (
    <Poster
      title="Lernplan"
      headline="Dein Lernplan schreibt sich selbst."
      art={(size) => <PlanRings modules={modules} size={size} open={open} />}
      quiet={<Button label="Selbst eintragen" variant="quiet" wide onPress={onSelf} />}
    >
      <Button
        label={unlockLabel(linked, begun ? GUIDES[begun].name : null)}
        variant="main"
        large
        wide
        onPress={unlock}
      />
    </Poster>
  );
}
