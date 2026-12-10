package io.github.pdotwalt.studiumautopilot.mailsocket

import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509TrustManager

/**
 * One TCP connection to a mail server, as iOS's `MailConnection`: it connects on the first read or write (iOS's stream task
 * does too), so the connection and the TLS handshake count against that call's timeout. TLS is the system's with
 * `ServerTrust`'s check for the server's fixed host name, and the handshake ends before the call's first byte goes or comes,
 * so a certificate that isn't valid for `mailserv`/`smtpserv` never carries one.
 *
 * Blocking calls: the Expo module runs them off the main thread.
 */
internal class MailConnection(
  val server: MailServer,
  private val dialer: Dialer,
  private val systemTrust: () -> X509TrustManager,
) {
  private val setup = Any()
  private val writing = Any()

  /** Held while a read waits on the socket: `startTls` refuses rather than switch the socket under it. */
  private val reading = ReentrantLock()

  /** The TCP socket, once connected. */
  @Volatile private var plain: Socket? = null

  /** What reads and writes go through: `plain`, or the TLS socket over it. */
  @Volatile private var socket: Socket? = null

  @Volatile private var trust: ServerTrust? = null

  /** TLS is on or asked for (IMAP from the start, SMTP after `startTls`). */
  private var tlsWanted = server.tlsFromStart
  private var handshakeDone = false

  @Volatile private var timedOut = false

  @Volatile private var closed = false

  /**
   * SMTP's STARTTLS, after the server's "220 Ready to start TLS". Once per connection, and only on the SMTP server. Refused
   * while plain-text bytes are waiting unread: they came before the handshake and must never read as if they came over TLS
   * (STARTTLS injection); the connection is closed then. Refused the same way while a read waits on the plain socket: bytes it
   * returned after this call would have come in plain text after the upgrade was asked for.
   */
  fun startTls() {
    if (!reading.tryLock()) {
      if (closed) throw MailException(MailErrorKind.CLOSED)
      close()
      throw MailException(MailErrorKind.TLS)
    }
    try {
      synchronized(setup) {
        if (closed) throw MailException(MailErrorKind.CLOSED)
        if (server != MailServer.SMTP || tlsWanted) throw MailException(MailErrorKind.TLS)
        val unread = try {
          plain?.getInputStream()?.available() ?: 0
        } catch (error: Exception) {
          throw mapped(error)
        }
        if (unread > 0) {
          close()
          throw MailException(MailErrorKind.TLS)
        }
        tlsWanted = true
      }
    } finally {
      reading.unlock()
    }
  }

  /**
   * Writes all of `data`. Before STARTTLS the SMTP connection takes only the commands that may go in plain text (`PlainSmtp`),
   * so a credential can't leave unencrypted whatever JavaScript does; anything else closes it.
   */
  fun write(data: ByteArray, timeoutMs: Double) {
    watched(timeoutMs) { ms ->
      val socket = ready(ms)
      if (socket !is SSLSocket && !PlainSmtp.allows(data)) {
        close()
        throw MailException(MailErrorKind.TLS)
      }
      synchronized(writing) {
        socket.getOutputStream().apply {
          write(data)
          flush()
        }
      }
    }
  }

  /** The next bytes (1 to 64 KB) as they arrive; null once the server closed the connection. One read at a time. */
  fun read(timeoutMs: Double): ByteArray? = watched(timeoutMs) { ms ->
    reading.lock()
    try {
      val socket = ready(ms)
      // A handshake in `ready` sets the timeout under the same lock: never two callers changing it at once.
      synchronized(setup) { socket.soTimeout = ms }
      val buffer = ByteArray(READ_MAX)
      val count = socket.getInputStream().read(buffer)
      if (count < 0) null else buffer.copyOf(count)
    } finally {
      reading.unlock()
    }
  }

  fun close() {
    closed = true
    drop()
  }

  /** Connected, and TLS up with its certificate checked when it is wanted. */
  private fun ready(timeoutMs: Int): Socket = synchronized(setup) {
    if (closed) throw MailException(MailErrorKind.CLOSED)
    var current = socket ?: dialer.dial(server.host, server.port, timeoutMs).also {
      plain = it
      socket = it
    }
    // Closed, or the watchdog fired, while a slow dial (name lookup) went on: it found no socket to close then.
    if (closed || timedOut) {
      drop()
      throw MailException(MailErrorKind.CLOSED)
    }
    if (tlsWanted && current !is SSLSocket) {
      current = secured(current)
      socket = current
    }
    if (current is SSLSocket && !handshakeDone) {
      try {
        current.soTimeout = timeoutMs
        current.startHandshake()
      } catch (error: Exception) {
        // Whatever ended the handshake (a certificate, a reset, a peer that isn't TLS), the connection is done: a later call must
        // not try a handshake again on a socket the failed one left in an unknown state. Its kind is taken before the close.
        val failure = mapped(error)
        close()
        throw failure
      }
      handshakeDone = true
    }
    current
  }

  private fun secured(tcp: Socket): SSLSocket {
    val check = ServerTrust(server.host, systemTrust())
    trust = check
    val context = SSLContext.getInstance("TLS")
    context.init(null, arrayOf(check), null)
    val tls = context.socketFactory.createSocket(tcp, server.host, server.port, true) as SSLSocket
    tls.sslParameters = tls.sslParameters.apply {
      serverNames = listOf(SNIHostName(server.host))
      protocols = tls.supportedProtocols.filter { it in PROTOCOLS }.toTypedArray()
    }
    return tls
  }

  /**
   * The socket's own timeout covers connecting, the handshake and reads; nothing bounds a write that the server doesn't take
   * up. A second after the timeout this closes the connection, which ends the call (iOS's watchdog, docs/mail.md).
   */
  private fun <T> watched(timeoutMs: Double, work: (Int) -> T): T {
    if (closed) throw MailException(MailErrorKind.CLOSED)
    val ms = if (timeoutMs >= 1) timeoutMs.coerceAtMost(MAX_TIMEOUT_MS).toInt() else 1
    val watchdog = WATCHDOG.schedule({
      timedOut = true
      drop()
    }, ms + WATCHDOG_GRACE_MS, TimeUnit.MILLISECONDS)
    try {
      return work(ms)
    } catch (error: Exception) {
      throw mapped(error)
    } finally {
      watchdog.cancel(false)
    }
  }

  /** The plain socket first: it ends a call blocked on the TLS socket, whose own close could wait for that call. */
  private fun drop() {
    runCatching { plain?.close() }
    runCatching { socket?.close() }
  }

  /** Only the kind survives, and the system exception's class name; never its message. */
  private fun mapped(error: Exception): MailException {
    val kind = when {
      trust?.failed == true -> MailErrorKind.CERTIFICATE
      timedOut -> MailErrorKind.TIMEOUT
      error is MailException -> return error
      closed -> MailErrorKind.CLOSED
      error is SocketTimeoutException -> MailErrorKind.TIMEOUT
      else -> return MailException(MailErrorKind.NETWORK, error.javaClass.simpleName)
    }
    if (kind == MailErrorKind.CERTIFICATE) close()
    return MailException(kind)
  }

  companion object {
    private const val READ_MAX = 65_536
    private const val WATCHDOG_GRACE_MS = 1_000L
    private const val MAX_TIMEOUT_MS = 600_000.0
    private val PROTOCOLS = setOf("TLSv1.3", "TLSv1.2")

    private val WATCHDOG: ScheduledExecutorService = Executors.newSingleThreadScheduledExecutor { run ->
      Thread(run, "mail-socket-watchdog").apply { isDaemon = true }
    }
  }
}

/**
 * What may go to the SMTP server before STARTTLS: whole lines of EHLO, HELO, STARTTLS, NOOP, RSET and QUIT (as the Windows app's
 * write guard). `packages/uni`'s SMTP code sends only EHLO and STARTTLS there, and QUIT when it gives up.
 */
internal object PlainSmtp {
  private val LINE = Regex("(?:(?:EHLO|HELO) [!-~]{1,255}|STARTTLS|NOOP|RSET|QUIT)")

  fun allows(data: ByteArray): Boolean {
    val text = String(data, Charsets.ISO_8859_1)
    if (!text.endsWith("\r\n")) return false
    return text.removeSuffix("\r\n").split("\r\n").all { LINE.matches(it) }
  }
}
