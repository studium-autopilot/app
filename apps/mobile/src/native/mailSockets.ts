/**
 * The Postfach's connections to the university's mail servers (`modules/mail-socket`, `docs/mail.md`): IMAP on
 * `mailserv.uni-tuebingen.de:993` with TLS from the first byte, SMTP on `smtpserv.uni-tuebingen.de:587` with STARTTLS. The module
 * fixes both hosts itself; JavaScript only says which server. A binary without the module (runtime 2 and older, tests) has no
 * sockets: `nativeMailSockets()` is null and the Postfach says it comes with the next app version.
 */
import { requireOptionalNativeModule } from "expo";
import {
  MAIL_SERVERS,
  UniError,
  type MailServer,
  type MailSocket,
  type MailSockets,
  type UniErrorKind,
} from "@studium-autopilot/uni";

interface MailSocketModule {
  open(server: MailServer): Promise<number>;
  startTls(id: number): Promise<void>;
  write(id: number, data: Uint8Array, timeoutMs: number): Promise<void>;
  read(id: number, timeoutMs: number): Promise<Uint8Array | null>;
  close(id: number): Promise<void>;
}

const WRITE_TIMEOUT_MS = 60_000;

/**
 * The `UniError` kind of a native error's code. A certificate that isn't valid for the server's host is `blocked-host` (the host
 * isn't the one the app may talk to), TLS asked twice or bytes refused before STARTTLS `protocol` (the Windows app's kind for
 * the same refusal): neither is a network that comes back by itself, and the refresh log keeps them apart.
 */
function mailErrorKind(code: string): UniErrorKind {
  switch (code) {
    case "ERR_MAIL_TIMEOUT":
      return "timeout";
    case "ERR_MAIL_CERTIFICATE":
      return "blocked-host";
    case "ERR_MAIL_TLS":
      return "protocol";
    default:
      return "network";
  }
}

/** Only the kind of a native error survives (its code), with the server's host: never anything the connection carried. */
function uniError(error: unknown, server: MailServer): UniError {
  const code = String((error as { code?: unknown } | null)?.code ?? "");
  return new UniError(mailErrorKind(code), { host: MAIL_SERVERS[server].host });
}

function socketOf(native: MailSocketModule, id: number, server: MailServer): MailSocket {
  const guarded = async <T>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run();
    } catch (error) {
      throw uniError(error, server);
    }
  };
  return {
    write: (bytes) => guarded(() => native.write(id, bytes, WRITE_TIMEOUT_MS)),
    read: (timeoutMs) => guarded(() => native.read(id, timeoutMs)),
    startTls: () => guarded(() => native.startTls(id)),
    close: () => native.close(id).catch(() => undefined),
  };
}

/** The device's mail sockets, or null in a binary without the module. */
export function nativeMailSockets(): MailSockets | null {
  const native = requireOptionalNativeModule<MailSocketModule>("MailSocket");
  if (!native) return null;
  return {
    async open(server) {
      try {
        return socketOf(native, await native.open(server), server);
      } catch (error) {
        throw uniError(error, server);
      }
    },
  };
}
