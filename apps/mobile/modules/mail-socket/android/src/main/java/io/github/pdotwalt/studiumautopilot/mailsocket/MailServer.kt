package io.github.pdotwalt.studiumautopilot.mailsocket

import java.net.InetSocketAddress
import java.net.Socket

/**
 * The two mail servers of the University of Tübingen, the only places this module connects to. JavaScript names a server by its
 * role ("imap", "smtp"), never by host, so a bug or a hostile mail can't open a connection anywhere else.
 *
 * IMAP is TLS from the first byte; SMTP starts in plain text and must be upgraded with STARTTLS before it authenticates.
 */
enum class MailServer(val role: String, val host: String, val port: Int, val tlsFromStart: Boolean) {
  IMAP("imap", "mailserv.uni-tuebingen.de", 993, true),
  SMTP("smtp", "smtpserv.uni-tuebingen.de", 587, false);

  companion object {
    fun of(role: String): MailServer? = entries.firstOrNull { it.role == role }

    fun isEndpoint(host: String, port: Int): Boolean = entries.any { it.host == host && it.port == port }
  }
}

/** Opens the TCP connection. The app's is `SYSTEM`; tests dial a local fake under the real host name. */
internal fun interface Dialer {
  fun dial(host: String, port: Int, timeoutMs: Int): Socket

  companion object {
    /** Refuses any host and port but the two servers' before it resolves or connects anything. */
    val SYSTEM = Dialer { host, port, timeoutMs ->
      if (!MailServer.isEndpoint(host, port)) throw MailException(MailErrorKind.UNKNOWN_SERVER)
      val socket = Socket()
      try {
        socket.connect(InetSocketAddress(host, port), timeoutMs)
      } catch (error: Exception) {
        socket.close()
        throw error
      }
      socket
    }
  }
}
