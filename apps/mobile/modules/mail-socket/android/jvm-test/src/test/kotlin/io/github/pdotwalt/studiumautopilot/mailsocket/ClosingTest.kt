package io.github.pdotwalt.studiumautopilot.mailsocket

import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Test

/** How a connection ends: the server closes it, JavaScript closes it, or the module goes away. */
class ClosingTest : SocketTest() {
  @Test
  fun `read gives null once the server closed the connection, and a closed connection is closed`() {
    val server = FakeServer { socket -> socket.getOutputStream().apply { write("220 bye\r\n".latin1()); flush() } }.closed()
    val (module) = sockets(smtp = server)
    val id = module.open("smtp")
    assertArrayEquals("220 bye\r\n".latin1(), module.read(id, 15_000.0))
    assertNull(module.read(id, 15_000.0))
    module.close(id)
    assertEquals(MailErrorKind.CLOSED, kindOf { module.read(id, 1_000.0) })
    assertEquals(MailErrorKind.CLOSED, kindOf { module.write(id, "QUIT\r\n".latin1(), 1_000.0) })
    assertEquals(MailErrorKind.CLOSED, kindOf { module.startTls(id) })
    assertEquals(MailErrorKind.CLOSED, kindOf { module.read(4711, 1_000.0) })
    module.close(4711)
  }

  @Test
  fun `closeAll ends every connection, also a read that waits`() {
    val server = FakeSmtp(TestCerts.Cert.SMTP).closed()
    val (module) = sockets(smtp = server)
    val id = module.open("smtp")
    module.text(id)
    var kind: MailErrorKind? = null
    val reader = Thread { kind = kindOf { module.read(id, 10_000.0) } }.apply { start() }
    Thread.sleep(200)
    module.closeAll()
    reader.join(3_000)
    assertFalse(reader.isAlive)
    assertEquals(MailErrorKind.CLOSED, kind)
  }

  @Test
  fun `a handshake that fails for any reason ends the connection, not only a certificate's`() {
    // A server that answers TLS with plain text: the handshake fails on the server's bytes, not on a certificate.
    val server = FakeServer { socket ->
      socket.getOutputStream().apply { write("* OK plain text\r\n".latin1()); flush() }
      Thread.sleep(2_000)
    }.closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    assertEquals(MailErrorKind.NETWORK, kindOf { module.read(id, 15_000.0) })
    assertEquals(MailErrorKind.CLOSED, kindOf { module.write(id, "a1 CAPABILITY\r\n".latin1(), 1_000.0) })
    assertEquals(MailErrorKind.CLOSED, kindOf { module.read(id, 1_000.0) })
  }
}
