package io.github.pdotwalt.studiumautopilot.mailsocket

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertSame
import org.junit.jupiter.api.Test

/**
 * The app's module, the one the Expo wrapper builds with the public constructor: the system's dialler and trust store. Every
 * other test builds the module through the internal constructor with a test dialler and the test CA.
 */
class SystemDefaultsTest : SocketTest() {
  @Test
  fun `the app's module (the public constructor) dials with the system dialler and trusts the system's store`() {
    val module = MailSockets()
    assertSame(Dialer.SYSTEM, module.dialer)
    assertSame(SystemTrust.manager, module.systemTrust())
  }

  @Test
  fun `the module's own trust is the system's store - a CA of the test (or of anyone else) isn't in it`() {
    val server = FakeImap(TestCerts.Cert.IMAP).closed()
    val dialer = TestDialer(mapOf(MailServer.IMAP.host to server.port))
    // The app's module's trust (`MailSockets()`, so `SystemTrust`): the JDK's cacerts here, Android's system CAs on the phone.
    val module = MailSockets(dialer.dialer, MailSockets().systemTrust)
    val id = module.open("imap")
    assertEquals(MailErrorKind.CERTIFICATE, kindOf { module.read(id, 15_000.0) })
    Thread.sleep(200)
    assertEquals(0, server.handshakes)
  }
}
