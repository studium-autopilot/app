/**
 * The Windows app only (docs/desktop.md › Mail): the Postfach's `MailSockets` over the bridge, in place of the iPhone's native
 * module (`mailSockets.ts`). As there, the renderer only names the server; the main process connects to its fixed host and port,
 * checks the certificate, and keeps the password rule: the login packages/uni writes here carries the placeholder the renderer reads
 * for the stored password, and the main process puts the password in only inside that PLAIN login on a TLS connection. A failure
 * comes back as data and is thrown here as the `UniError` the mail code expects.
 */
import type { MailSocket, MailSockets } from "@studium-autopilot/uni";
import type { DesktopMail } from "./desktopBridge";
import { unwrapWired } from "./desktopTransport";

export function desktopMailSockets(mail: DesktopMail): MailSockets {
  return {
    async open(server) {
      const id = unwrapWired(await mail.open(server));
      const socket: MailSocket = {
        write: async (bytes) => void unwrapWired(await mail.write(id, bytes)),
        read: async (timeoutMs) => unwrapWired(await mail.read(id, timeoutMs)),
        startTls: async () => void unwrapWired(await mail.startTls(id)),
        close: () => mail.close(id).catch(() => undefined),
      };
      return socket;
    },
  };
}
