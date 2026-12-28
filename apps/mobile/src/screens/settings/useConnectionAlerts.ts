import { useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { useToast } from "../../ui";
import { useNow } from "../model/useNow";
import { connectionAlert } from "./assistantText";
import { connectionAlertQueue } from "./connectionAlertQueue";
import { consentNotice } from "./consentNotice";

/**
 * "Neue Verbindung: claude.ai – warst du das?" wherever the app is, for each connection the server lists as new (docs/connector.md
 * › Pairing and code phishing), in the order and with the answers of `connectionAlertQueue.ts`. "Ja" acknowledges it, "Nein,
 * trennen" ends it, and says so when the server couldn't be told; one that ended before the student saw it says so, and "OK" lets
 * it go. A background upload that hears of one leaves it for the next time the app is open: nothing about it goes to the lock
 * screen. After them, once, a student who linked under an older consent is told what it says now.
 */
export function useConnectionAlerts(): void {
  const { connector, ready } = useSnapshotSelector((s) => ({ connector: s.connector, ready: s.ready }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  // The queue lives as long as the app; what it calls is the current render's.
  const latest = useRef({ actions, toast, today, from: connector.consentNotice });
  useEffect(() => {
    latest.current = { actions, toast, today, from: connector.consentNotice };
  });
  const [queue] = useState(() =>
    connectionAlertQueue({
      show: (connection, answer) => {
        const { title, message, ended } = connectionAlert(connection, latest.current.today);
        Alert.alert(
          title,
          message,
          ended
            ? [{ text: "OK", onPress: () => answer("confirm") }]
            : [
                { text: "Nein, trennen", style: "destructive", onPress: () => answer("end") },
                { text: "Ja", onPress: () => answer("confirm") },
              ],
          { cancelable: false },
        );
      },
      end: (id) => latest.current.actions.connector.endConnection(id),
      confirm: (id) => latest.current.actions.connector.confirmConnection(id),
      tell: (text) => latest.current.toast({ text }),
      showNotice: (read) => {
        const { title, message } = consentNotice(latest.current.from ?? 1);
        Alert.alert(title, message, [{ text: "OK", onPress: read }], { cancelable: false });
      },
      noticeRead: () => latest.current.actions.connector.consentNoticeSeen(),
    }),
  );
  useEffect(() => {
    if (ready) queue.offer(connector.connections, connector.consentNotice !== null);
  }, [ready, connector.connections, connector.consentNotice, queue]);
}
