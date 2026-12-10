package io.github.pdotwalt.studiumautopilot.mailsocket

import java.net.InetAddress
import java.net.ServerSocket
import java.net.SocketTimeoutException
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test

/** The two servers: JavaScript names a role, and the dialler reaches the two fixed hosts and ports and nothing else. */
class ServersTest : SocketTest() {
  @Test
  fun `go to the two fixed hosts and ports only - JavaScript names a role, never a host`() {
    val imap = FakeImap(TestCerts.Cert.IMAP).closed()
    val smtp = FakeSmtp(TestCerts.Cert.SMTP).closed()
    val (module, dialer) = sockets(imap, smtp)
    assertEquals("* OK fake IMAP ready\r\n", module.text(module.open("imap")))
    assertEquals("220 fake ESMTP\r\n", module.text(module.open("smtp")))
    assertEquals(listOf("mailserv.uni-tuebingen.de:993", "smtpserv.uni-tuebingen.de:587"), dialer.dialled)
    for (other in listOf("pop3", "IMAP", "imap ", "", "mailserv.uni-tuebingen.de", "mailserv.uni-tuebingen.de:993", "boese.example.org:25")) {
      assertEquals(MailErrorKind.UNKNOWN_SERVER, kindOf { module.open(other) }, other)
    }
    assertEquals(2, dialer.dialled.size)
  }

  @Test
  fun `the system dialler refuses any other host or port before it resolves or connects`() {
    val listener = ServerSocket(0, 1, InetAddress.getLoopbackAddress()).closed()
    val others = listOf(
      "127.0.0.1" to listener.localPort,
      "localhost" to listener.localPort,
      "mailserv.uni-tuebingen.de" to 143,
      "mailserv.uni-tuebingen.de" to 587,
      "smtpserv.uni-tuebingen.de" to 993,
      "smtpserv.uni-tuebingen.de" to 465,
      "boese.example.org" to 993,
    )
    for ((host, port) in others) {
      assertEquals(MailErrorKind.UNKNOWN_SERVER, kindOf { Dialer.SYSTEM.dial(host, port, 1_000).close() }, "$host:$port")
    }
    listener.soTimeout = 300
    assertThrows(SocketTimeoutException::class.java) { listener.accept() }
  }
}
