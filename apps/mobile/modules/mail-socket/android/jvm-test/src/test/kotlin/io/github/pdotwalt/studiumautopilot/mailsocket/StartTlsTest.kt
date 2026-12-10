package io.github.pdotwalt.studiumautopilot.mailsocket

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** SMTP and STARTTLS: what may go out before TLS, the upgrade of the same connection, and when it is refused. */
class StartTlsTest : SocketTest() {
  private fun smtpUpToStartTls(module: MailSockets, id: Int) {
    assertEquals("220 fake ESMTP\r\n", module.text(id))
    module.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0)
    assertTrue(module.text(id)!!.contains("STARTTLS"))
    module.write(id, "STARTTLS\r\n".latin1(), 15_000.0)
    assertEquals("220 2.0.0 Ready to start TLS\r\n", module.text(id))
  }

  @Test
  fun `STARTTLS upgrades the same connection, and AUTH goes only over TLS`() {
    val server = FakeSmtp(TestCerts.Cert.SMTP).closed()
    val (module) = sockets(smtp = server)
    val id = module.open("smtp")
    smtpUpToStartTls(module, id)
    module.startTls(id)
    module.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0)
    assertTrue(module.text(id)!!.contains("AUTH PLAIN"))
    module.write(id, "AUTH PLAIN AHp4YWJjMDEAcGxhY2Vob2xkZXI=\r\n".latin1(), 15_000.0)
    assertTrue(module.text(id)!!.startsWith("235 "))
    assertEquals(
      listOf("plain: EHLO [127.0.0.1]", "plain: STARTTLS", "tls: EHLO [127.0.0.1]", "tls: AUTH PLAIN AHp4YWJjMDEAcGxhY2Vob2xkZXI="),
      server.lines,
    )
  }

  @Test
  fun `before STARTTLS only EHLO, HELO, STARTTLS, NOOP, RSET and QUIT go out, as whole lines`() {
    val refused = listOf(
      "AUTH PLAIN AHp4YWJjMDEAcGxhY2Vob2xkZXI=\r\n",
      "EHLO [127.0.0.1]\r\nAUTH PLAIN AHp4YWJjMDEAcGxhY2Vob2xkZXI=\r\n",
      "AUTH LOGIN\r\n",
      "MAIL FROM:<a@example.org>\r\n",
      "EHLO [127.0.0.1]",
      "STARTTLS\r\nX",
      "ehlo [127.0.0.1]\r\n",
    )
    for (line in refused) {
      val server = FakeSmtp(TestCerts.Cert.SMTP).closed()
      val (module) = sockets(smtp = server)
      val id = module.open("smtp")
      assertEquals("220 fake ESMTP\r\n", module.text(id))
      assertEquals(MailErrorKind.TLS, kindOf { module.write(id, line.latin1(), 15_000.0) }, line)
      assertEquals(MailErrorKind.CLOSED, kindOf { module.read(id, 1_000.0) }, "closed after $line")
      Thread.sleep(100)
      assertEquals(emptyList<String>(), server.lines, line)
    }
    val server = FakeSmtp(TestCerts.Cert.SMTP).closed()
    val (module) = sockets(smtp = server)
    val id = module.open("smtp")
    module.text(id)
    for (line in listOf("EHLO [127.0.0.1]", "HELO [127.0.0.1]", "NOOP", "RSET")) {
      module.write(id, "$line\r\n".latin1(), 15_000.0)
      assertNotNull(module.text(id))
    }
    module.write(id, "QUIT\r\n".latin1(), 15_000.0)
    assertEquals("221 2.0.0 Bye\r\n", module.text(id))
  }

  @Test
  fun `a certificate for another host or a self-signed one ends SMTP before anything but EHLO and STARTTLS`() {
    for (cert in listOf(TestCerts.Cert.WRONG_HOST, TestCerts.Cert.SELF_SIGNED, TestCerts.Cert.OTHER_CA)) {
      val server = FakeSmtp(cert).closed()
      val (module) = sockets(smtp = server)
      val id = module.open("smtp")
      smtpUpToStartTls(module, id)
      module.startTls(id)
      assertEquals(MailErrorKind.CERTIFICATE, kindOf { module.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0) }, cert.name)
      assertEquals(MailErrorKind.CLOSED, kindOf { module.write(id, "AUTH PLAIN AHp4\r\n".latin1(), 15_000.0) })
      Thread.sleep(200)
      assertEquals(0, server.handshakes, cert.name)
      assertEquals(listOf("plain: EHLO [127.0.0.1]", "plain: STARTTLS"), server.lines, cert.name)
    }
  }

  @Test
  fun `STARTTLS is refused on IMAP`() {
    val server = FakeImap(TestCerts.Cert.IMAP).closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    assertNotNull(module.text(id))
    assertEquals(MailErrorKind.TLS, kindOf { module.startTls(id) })
  }

  @Test
  fun `STARTTLS is refused a second time on SMTP`() {
    val server = FakeSmtp(TestCerts.Cert.SMTP).closed()
    val (module) = sockets(smtp = server)
    val id = module.open("smtp")
    smtpUpToStartTls(module, id)
    module.startTls(id)
    assertEquals(MailErrorKind.TLS, kindOf { module.startTls(id) })
    module.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0)
    assertEquals(MailErrorKind.TLS, kindOf { module.startTls(id) })
    waitFor { server.handshakes == 1 }
  }

  @Test
  fun `STARTTLS is refused while plain-text bytes are unread - they would read as if they came over TLS`() {
    // The "220" and the injected line as they arrive, none of it read yet; then the injected line alone, after the "220".
    for (readFirst in listOf(false, true)) {
      val server = FakeSmtp(TestCerts.Cert.SMTP, afterStartTls = "235 2.7.0 Authentication successful\r\n", injectDelayMs = 100).closed()
      val (module) = sockets(smtp = server)
      val id = module.open("smtp")
      assertEquals("220 fake ESMTP\r\n", module.text(id))
      module.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0)
      module.text(id)
      module.write(id, "STARTTLS\r\n".latin1(), 15_000.0)
      if (readFirst) assertEquals("220 2.0.0 Ready to start TLS\r\n", module.text(id))
      Thread.sleep(400)
      assertEquals(MailErrorKind.TLS, kindOf { module.startTls(id) }, "read first: $readFirst")
      assertEquals(MailErrorKind.CLOSED, kindOf { module.read(id, 1_000.0) }, "closed")
    }
  }

  @Test
  fun `STARTTLS is refused while a read waits on the plain socket - what it returned would have come after the upgrade`() {
    val server = FakeSmtp(TestCerts.Cert.SMTP).closed()
    val (module) = sockets(smtp = server)
    val id = module.open("smtp")
    smtpUpToStartTls(module, id)
    var kind: MailErrorKind? = null
    val reader = Thread { kind = kindOf { module.read(id, 10_000.0) } }.apply { start() }
    Thread.sleep(300)
    assertEquals(MailErrorKind.TLS, kindOf { module.startTls(id) })
    reader.join(9_000)
    assertFalse(reader.isAlive, "the waiting read ends with the connection")
    assertEquals(MailErrorKind.CLOSED, kind)
    assertEquals(0, server.handshakes)
  }
}
