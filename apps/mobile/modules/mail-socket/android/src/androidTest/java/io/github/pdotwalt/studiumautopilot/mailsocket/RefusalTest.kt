package io.github.pdotwalt.studiumautopilot.mailsocket

import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Rule 10 on the device, through the calls the Expo module makes (`MailCalls`) and Android's own TLS (Conscrypt) and trust store:
 * a certificate that isn't valid for the server's fixed host is refused before a byte goes either way, with the iOS module's
 * code. Local servers on the emulator's loopback stand in for the university's, dialled under the real host names.
 */
@RunWith(AndroidJUnit4::class)
class RefusalTest {
  private val ca = DeviceCerts.ca()

  @Test
  fun aCertificateForTheHostFromATrustedCaCarriesBytesBothWays() {
    // The control: the same server, CA and handshake as the refusals below pass when the certificate fits.
    LocalServer.imap(DeviceCerts.serverContext(DeviceCerts.server(MailServer.IMAP.host, ca))).use { server ->
      val (calls) = localCalls(imap = server, trust = DeviceCerts.trusting(ca))
      runBlocking {
        val id = calls.open("imap")
        assertEquals("* OK local IMAP ready\r\n", calls.read(id, 15_000.0)?.toString(Charsets.ISO_8859_1))
        calls.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0)
        settle { server.received.isNotEmpty() }
        calls.close(id)
      }
      assertEquals(1, server.handshakes.get())
      assertEquals("a1 CAPABILITY\r\n", server.received)
    }
  }

  @Test
  fun aCertificateForAnotherHostIsRefusedBeforeAByteGoesEitherWay() {
    LocalServer.imap(DeviceCerts.serverContext(DeviceCerts.server(DeviceCerts.CANARY, ca))).use { server ->
      val (calls) = localCalls(imap = server, trust = DeviceCerts.trusting(ca))
      val id = runBlocking { calls.open("imap") }
      assertEquals("ERR_MAIL_CERTIFICATE", codeOf { calls.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0) })
      assertEquals("the connection is gone", "ERR_MAIL_CLOSED", codeOf { calls.read(id, 1_000.0) })
      settle()
      assertEquals(1, server.accepted.get())
      assertEquals("the client ended the handshake", 0, server.handshakes.get())
      assertEquals("", server.received)
    }
  }

  @Test
  fun aSelfSignedCertificateIsRefusedByTheSystemTrustStore() {
    LocalServer.imap(DeviceCerts.serverContext(DeviceCerts.server(MailServer.IMAP.host, null))).use { server ->
      // The app's module's trust: `MailSockets()`'s, Android's system store.
      val (calls) = localCalls(imap = server, trust = MailSockets().systemTrust())
      val id = runBlocking { calls.open("imap") }
      assertEquals("ERR_MAIL_CERTIFICATE", codeOf { calls.read(id, 15_000.0) })
      settle()
      assertEquals(1, server.accepted.get())
      assertEquals(0, server.handshakes.get())
      assertEquals("", server.received)
    }
  }

  @Test
  fun aCertificateForTheHostFromACaOutsideTheSystemStoreIsRefused() {
    LocalServer.imap(DeviceCerts.serverContext(DeviceCerts.server(MailServer.IMAP.host, ca))).use { server ->
      val (calls) = localCalls(imap = server, trust = MailSockets().systemTrust())
      val id = runBlocking { calls.open("imap") }
      assertEquals("ERR_MAIL_CERTIFICATE", codeOf { calls.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0) })
      settle()
      assertEquals(0, server.handshakes.get())
      assertEquals("", server.received)
    }
  }

  @Test
  fun smtpAfterStartTlsRefusesASelfSignedCertificateAndSentNothingButEhloAndStartTlsInPlainText() {
    LocalServer.smtp(DeviceCerts.serverContext(DeviceCerts.server(MailServer.SMTP.host, null))).use { server ->
      val (calls) = localCalls(smtp = server, trust = MailSockets().systemTrust())
      val id = runBlocking { calls.open("smtp") }
      runBlocking {
        assertEquals("220 local ESMTP\r\n", calls.read(id, 15_000.0)?.toString(Charsets.ISO_8859_1))
        calls.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0)
        assertTrue(calls.read(id, 15_000.0)!!.toString(Charsets.ISO_8859_1).endsWith("250 STARTTLS\r\n"))
        calls.write(id, "STARTTLS\r\n".latin1(), 15_000.0)
        assertEquals("220 2.0.0 Ready to start TLS\r\n", calls.read(id, 15_000.0)?.toString(Charsets.ISO_8859_1))
        calls.startTls(id)
      }
      assertEquals("ERR_MAIL_CERTIFICATE", codeOf { calls.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0) })
      settle()
      assertEquals(0, server.handshakes.get())
      assertEquals("EHLO [127.0.0.1]\r\nSTARTTLS\r\n", server.received)
    }
  }

  @Test
  fun smtpTakesNoAuthBeforeStartTls() {
    LocalServer.smtp(DeviceCerts.serverContext(DeviceCerts.server(MailServer.SMTP.host, ca))).use { server ->
      val (calls) = localCalls(smtp = server, trust = DeviceCerts.trusting(ca))
      val id = runBlocking { calls.open("smtp") }
      runBlocking { calls.read(id, 15_000.0) }
      assertEquals("ERR_MAIL_TLS", codeOf { calls.write(id, "AUTH PLAIN AHRlc3QAdGVzdA==\r\n".latin1(), 15_000.0) })
      assertEquals("ERR_MAIL_CLOSED", codeOf { calls.write(id, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0) })
      settle()
      assertEquals("", server.received)
    }
  }

  @Test
  fun startTlsOnlyOnSmtpAndOnce() {
    LocalServer.smtp(DeviceCerts.serverContext(DeviceCerts.server(MailServer.SMTP.host, ca))).use { server ->
      val (calls) = localCalls(smtp = server, trust = DeviceCerts.trusting(ca))
      runBlocking {
        assertEquals("ERR_MAIL_TLS", codeOf { calls.startTls(calls.open("imap")) })
        val id = calls.open("smtp")
        calls.read(id, 15_000.0)
        calls.startTls(id)
        assertEquals("ERR_MAIL_TLS", codeOf { calls.startTls(id) })
      }
    }
  }
}
