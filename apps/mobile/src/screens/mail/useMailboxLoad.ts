import type { Mailbox, MailFilter, MailFolder } from "@studium-autopilot/uni";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { AppState } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { loadFolder } from "./mailSession";
import { useFolder } from "./mailStore";

/** How often an open list looks for new mail. */
const LOOK_MS = 2 * 60_000;

/**
 * Loads the list every time it comes into view or changes; a list loaded under a minute ago stays as it is. While the student has
 * it open, it looks for new mail every two minutes and when they return to the app. Never while the app is in the background or
 * another page is open: the Postfach fetches nothing the student isn't looking at.
 */
export function useMailboxLoad(mailbox: Mailbox | null, folder: MailFolder, filter: MailFilter | null): void {
  const clock = useSnapshotSelector((s) => s.clock);
  const { loadedAt, total } = useFolder(folder, filter);
  const doubtful = loadedAt === null && total !== null;
  useFocusEffect(
    useCallback(() => {
      if (!mailbox) return;
      void loadFolder(mailbox, folder, "first", clock.now(), filter);
      const look = () => {
        if (AppState.currentState === "active") void loadFolder(mailbox, folder, "quiet", clock.now(), filter);
      };
      const timer = setInterval(look, LOOK_MS);
      const returned = AppState.addEventListener("change", (state) => state === "active" && look());
      return () => {
        clearInterval(timer);
        returned.remove();
      };
    }, [mailbox, folder, filter, clock]),
  );
  // A list in view that may be wrong (a move nobody confirmed) is put right at once, not two minutes later.
  useFocusEffect(
    useCallback(() => {
      if (mailbox && doubtful) void loadFolder(mailbox, folder, "quiet", clock.now(), filter);
    }, [mailbox, folder, filter, clock, doubtful]),
  );
}
