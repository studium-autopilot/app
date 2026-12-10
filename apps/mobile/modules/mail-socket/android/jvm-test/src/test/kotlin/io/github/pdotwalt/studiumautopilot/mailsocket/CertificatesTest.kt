package io.github.pdotwalt.studiumautopilot.mailsocket

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** IMAP's TLS from the first byte, and the certificate check: only a certificate for the host from a trusted CA carries a byte. */
class CertificatesTest : SocketTest() {
  @Test
  fun `IMAP speaks TLS from the first byte - the first thing on the wire is the ClientHello for the IMAP host`() {
    val server = FirstBytes().closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    assertNotNull(kindOf { module.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0) })
    val first = server.first ?: ByteArray(0)
    val text = String(first, Charsets.ISO_8859_1)
    // A TLS handshake record (0x16) whose server name is the IMAP host; no IMAP command in clear text.
    assertEquals(0x16, first.firstOrNull()?.toInt(), "first byte")
    assertTrue(text.contains("mailserv.uni-tuebingen.de"), "SNI")
    assertFalse(text.contains("CAPABILITY"))
  }

  @Test
  fun `IMAP with the right certificate carries bytes both ways, also under a wildcard certificate`() {
    for (cert in listOf(TestCerts.Cert.IMAP, TestCerts.Cert.WILDCARD)) {
      val server = FakeImap(cert).closed()
      val (module) = sockets(imap = server)
      val id = module.open("imap")
      assertEquals("* OK fake IMAP ready\r\n", module.text(id), cert.name)
      module.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0)
      module.close(id)
      waitFor { server.received == "a1 CAPABILITY\r\n" }
    }
  }

  @Test
  fun `a certificate for another host is refused before a byte goes either way`() {
    val server = FakeImap(TestCerts.Cert.WRONG_HOST).closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    assertEquals(MailErrorKind.CERTIFICATE, kindOf { module.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0) })
    assertEquals(MailErrorKind.CLOSED, kindOf { module.read(id, 1_000.0) }, "the connection is gone")
    Thread.sleep(200)
    assertEquals(0, server.handshakes, "the client ended the handshake")
    assertEquals("", server.received)
  }

  @Test
  fun `a self-signed certificate is refused`() {
    val server = FakeImap(TestCerts.Cert.SELF_SIGNED).closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    assertEquals(MailErrorKind.CERTIFICATE, kindOf { module.read(id, 15_000.0) })
    Thread.sleep(200)
    assertEquals(0, server.handshakes)
    assertEquals("", server.received)
  }

  @Test
  fun `a certificate from a CA outside the trust store is refused`() {
    val server = FakeImap(TestCerts.Cert.OTHER_CA).closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    assertEquals(MailErrorKind.CERTIFICATE, kindOf { module.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0) })
    Thread.sleep(200)
    assertEquals(0, server.handshakes)
    assertEquals("", server.received)
  }
}
