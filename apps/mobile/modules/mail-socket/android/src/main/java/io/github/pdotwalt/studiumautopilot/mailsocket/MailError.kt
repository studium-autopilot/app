package io.github.pdotwalt.studiumautopilot.mailsocket

/**
 * The failures JavaScript sees, as the iOS module's exceptions: `code` is the code Expo derives there from the exception's class
 * name (`MailTimeoutException` → `ERR_MAIL_TIMEOUT`), `reason` its text. `apps/mobile/src/native/mailSockets.ts` reads the code
 * only, so both platforms fail alike.
 */
enum class MailErrorKind(val code: String, val reason: String) {
  UNKNOWN_SERVER("ERR_MAIL_UNKNOWN_SERVER", "Only the university's IMAP and SMTP servers"),
  TIMEOUT("ERR_MAIL_TIMEOUT", "No answer from the mail server in time"),
  CLOSED("ERR_MAIL_CLOSED", "The mail connection is closed"),
  TLS("ERR_MAIL_TLS", "TLS is already on, or this server has no STARTTLS"),
  CERTIFICATE("ERR_MAIL_CERTIFICATE", "The mail server's certificate isn't valid for its host"),
  NETWORK("ERR_MAIL_NETWORK", "The mail connection failed"),
}

/**
 * A failure by kind only. `system` (NETWORK only) is the class name of the system's exception, as iOS gives the error's domain
 * and code; the exception itself is never kept as the cause, since its message can hold what the server sent (an alert, a
 * certificate's names).
 */
class MailException(val kind: MailErrorKind, val system: String? = null) :
  Exception(if (system == null) kind.reason else "${kind.reason} ($system)") {
  val code: String get() = kind.code
}
