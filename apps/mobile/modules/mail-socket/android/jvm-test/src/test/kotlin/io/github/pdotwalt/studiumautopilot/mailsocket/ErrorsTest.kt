package io.github.pdotwalt.studiumautopilot.mailsocket

import java.io.PrintWriter
import java.io.StringWriter
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** The errors JavaScript sees: the iOS module's kinds and codes, carrying nothing of the connection. */
class ErrorsTest : SocketTest() {
  @Test
  fun `error kinds and codes are the iOS module's (Expo's code of each exception class)`() {
    assertEquals(
      mapOf(
        "ERR_MAIL_UNKNOWN_SERVER" to "Only the university's IMAP and SMTP servers",
        "ERR_MAIL_TIMEOUT" to "No answer from the mail server in time",
        "ERR_MAIL_CLOSED" to "The mail connection is closed",
        "ERR_MAIL_TLS" to "TLS is already on, or this server has no STARTTLS",
        "ERR_MAIL_CERTIFICATE" to "The mail server's certificate isn't valid for its host",
        "ERR_MAIL_NETWORK" to "The mail connection failed",
      ),
      MailErrorKind.entries.associate { it.code to it.reason },
    )
    assertEquals("The mail connection failed (SSLHandshakeException)", MailException(MailErrorKind.NETWORK, "SSLHandshakeException").message)
  }

  @Test
  fun `errors carry their kind only - no certificate name, no server text, no cause`() {
    val failures = mutableListOf<MailException>()
    val wrongHost = FakeImap(TestCerts.Cert.WRONG_HOST).closed()
    // A server that answers TLS with plain text: the handshake fails on the server's bytes.
    val plainText = FakeServer { socket ->
      socket.getOutputStream().apply { write("* OK ${TestCerts.CANARY} ready\r\n".latin1()); flush() }
      Thread.sleep(2_000)
    }.closed()
    for (server in listOf(wrongHost, plainText)) {
      val (module) = sockets(imap = server)
      val id = module.open("imap")
      failures += assertThrows(MailException::class.java) { module.read(id, 15_000.0) }
    }
    assertEquals(MailErrorKind.CERTIFICATE, failures[0].kind)
    assertEquals(MailErrorKind.NETWORK, failures[1].kind)
    for (failure in failures) {
      assertNull(failure.cause)
      assertEquals(0, failure.suppressed.size)
      val everything = StringWriter().also { failure.printStackTrace(PrintWriter(it)) }.toString()
      assertFalse(everything.contains(TestCerts.CANARY, ignoreCase = true), everything)
      assertFalse(everything.contains("example.org"), everything)
      assertTrue(failure.message == failure.kind.reason || failure.message!!.matches(Regex("${Regex.escape(failure.kind.reason)} \\([A-Za-z]+\\)")))
    }
  }
}
