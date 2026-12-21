/**
 * Which alert about the connections comes next and what its answer does (`useConnectionAlerts.ts` shows them): one at a time,
 * each new connection once per launch. "Nein, trennen" that the server didn't confirm (offline, an error) says so, as Einstellungen'
 * Trennen does, and the connection stays new: Einstellungen keeps it as "Neu" with Trennen, and the alert asks again the next time
 * the server lists it. The student who typed a phished code must never believe it ended while it still reads. After them, once,
 * the notice of what the consent says now that it didn't when the student linked (`ConnectorSnapshot.consentNotice`): a new
 * connection always comes first, and the two never stand on top of each other.
 */
import type { Connection } from "@studium-autopilot/connector/client";
import { failureText } from "./assistantText";

export type AlertAnswer = "end" | "confirm";

export interface ConnectionAlertDeps {
  /** Shows the alert for `connection`; `answer` gets the student's choice. */
  show(connection: Connection, answer: (choice: AlertAnswer) => void): void;
  /** Trennen; false when the server couldn't be told. */
  end(id: string): Promise<boolean>;
  confirm(id: string): Promise<void>;
  /** One sentence for the student, a toast. */
  tell(text: string): void;
  /** Shows the consent's notice; `read` once the student closed it. */
  showNotice(read: () => void): void;
  /** The notice was read: it never comes again. */
  noticeRead(): Promise<void>;
}

export function connectionAlertQueue(deps: ConnectionAlertDeps): {
  offer(connections: readonly Connection[], notice?: boolean): void;
} {
  const shown = new Set<string>();
  let open = false;
  let noticeShown = false;
  return {
    /**
     * The connections as the server last listed them: the first new one not asked about yet gets its alert; with none, the notice
     * when it is due and not shown in this launch.
     */
    offer(connections, notice = false) {
      if (open) return;
      const next = connections.find((connection) => connection.new && !shown.has(connection.id));
      if (!next) return void (notice && !noticeShown && showNotice());
      shown.add(next.id);
      open = true;
      deps.show(next, (choice) => {
        open = false;
        if (choice === "confirm") return void deps.confirm(next.id);
        void deps.end(next.id).then(
          (ended) => ended || notEnded(next.id),
          () => notEnded(next.id),
        );
      });
    },
  };

  function showNotice(): void {
    noticeShown = true;
    open = true;
    deps.showNotice(() => {
      open = false;
      void deps.noticeRead();
    });
  }

  function notEnded(id: string): void {
    shown.delete(id);
    deps.tell(failureText("offline", null));
  }
}
