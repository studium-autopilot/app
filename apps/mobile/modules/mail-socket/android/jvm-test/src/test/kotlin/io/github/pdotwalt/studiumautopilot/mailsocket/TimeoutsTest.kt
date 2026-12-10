package io.github.pdotwalt.studiumautopilot.mailsocket

import java.time.Duration
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertTimeoutPreemptively
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.function.ThrowingSupplier

/** Each call's own timeout: a read, a handshake, and a write the watchdog ends. */
class TimeoutsTest : SocketTest() {
  @Test
  fun `a read times out after its own timeout, not only at the watchdog`() {
    val server = FakeSmtp(TestCerts.Cert.SMTP).closed()
    val (module) = sockets(smtp = server)
    val id = module.open("smtp")
    module.text(id)
    val started = System.nanoTime()
    assertEquals(MailErrorKind.TIMEOUT, kindOf { module.read(id, 300.0) })
    val elapsed = Duration.ofNanos(System.nanoTime() - started).toMillis()
    assertTrue(elapsed in 250..1_250, "took $elapsed ms")
    // The connection survives a read's timeout, as on iOS.
    module.write(id, "NOOP\r\n".latin1(), 15_000.0)
    assertEquals("250 2.0.0 Ok\r\n", module.text(id))
  }

  @Test
  fun `a TLS handshake the server never answers times out`() {
    val server = SilentServer().closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    val started = System.nanoTime()
    assertEquals(MailErrorKind.TIMEOUT, kindOf { module.read(id, 300.0) })
    val elapsed = Duration.ofNanos(System.nanoTime() - started).toMillis()
    assertTrue(elapsed in 250..1_250, "took $elapsed ms")
  }

  @Test
  fun `a write the server never takes up ends a second after its timeout - the watchdog closes the connection`() {
    val server = FakeImap(TestCerts.Cert.IMAP, hold = true).closed()
    val (module) = sockets(imap = server)
    val id = module.open("imap")
    assertNotNull(module.text(id))
    val started = System.nanoTime()
    val kind = assertTimeoutPreemptively(Duration.ofSeconds(10), ThrowingSupplier { kindOf { module.write(id, ByteArray(64 * 1024 * 1024), 300.0) } })
    val elapsed = Duration.ofNanos(System.nanoTime() - started).toMillis()
    assertEquals(MailErrorKind.TIMEOUT, kind)
    assertTrue(elapsed in 1_200..3_000, "took $elapsed ms")
    assertEquals(MailErrorKind.TIMEOUT, kindOf { module.read(id, 1_000.0) }, "the connection is gone")
  }
}
