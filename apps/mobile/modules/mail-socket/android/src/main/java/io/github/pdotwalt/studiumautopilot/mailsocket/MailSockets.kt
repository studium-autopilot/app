package io.github.pdotwalt.studiumautopilot.mailsocket

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.X509TrustManager

/**
 * Byte streams to the university's mail servers for the Postfach (`docs/mail.md`), the Android core of the `MailSocket` Expo
 * module: the same functions, errors and timeouts as `modules/mail-socket/ios`, so `src/native/mailSockets.ts` runs unchanged.
 * JavaScript speaks IMAP and SMTP itself (`packages/uni/src/mail`); this only connects, upgrades SMTP to TLS, and moves bytes.
 *
 * - `open("imap" | "smtp")` names `mailserv.uni-tuebingen.de:993` (TLS from the first byte) or `smtpserv.uni-tuebingen.de:587`
 *   (plain until `startTls`). There is no way to name another host or port.
 * - TLS is the system's trust with a check for that host name; a certificate that doesn't fit never yields a byte.
 * - Failures are `MailException`s with their kind only, never data of the connection.
 *
 * Plain JVM code (no `android.*`), tested with JUnit in `modules/mail-socket/android/jvm-test`. Every call but `open` and
 * `close` blocks.
 */
class MailSockets internal constructor(
  internal val dialer: Dialer,
  internal val systemTrust: () -> X509TrustManager,
) {
  /** The app's module (the Expo wrapper's): the system's dialler and trust store, which a test reads back. */
  constructor() : this(Dialer.SYSTEM, { SystemTrust.manager })

  private val next = AtomicInteger(1)
  private val open = ConcurrentHashMap<Int, MailConnection>()

  /** A number for a new connection to `server`; it connects on the first `read` or `write`. */
  fun open(server: String): Int {
    val known = MailServer.of(server) ?: throw MailException(MailErrorKind.UNKNOWN_SERVER)
    val id = next.getAndIncrement()
    open[id] = MailConnection(known, dialer, systemTrust)
    return id
  }

  fun startTls(id: Int) = connection(id).startTls()

  fun write(id: Int, data: ByteArray, timeoutMs: Double) = connection(id).write(data, timeoutMs)

  /** The next bytes, or null once the server closed the connection. */
  fun read(id: Int, timeoutMs: Double): ByteArray? = connection(id).read(timeoutMs)

  fun close(id: Int) {
    open.remove(id)?.close()
  }

  /** The module goes away (Expo's `OnDestroy`). */
  fun closeAll() {
    for (id in open.keys.toList()) close(id)
  }

  private fun connection(id: Int) = open[id] ?: throw MailException(MailErrorKind.CLOSED)
}
