package io.github.pdotwalt.studiumautopilot.mailsocket

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.security.KeyFactory
import java.security.KeyPair
import java.security.KeyStore
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.security.spec.PKCS8EncodedKeySpec
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * A CA the user added to Android's store is refused: from API 24 an app trusts only the system's CAs unless its Network Security
 * Config says otherwise, and the app's says nothing. Two runs with a root shell between them (src/androidTest/README.md):
 * `-e userCa prepare` makes the CA, the shell puts it into the user store, `-e userCa installed` checks it is there and refused.
 * Skipped without the argument, so `connectedAndroidTest` passes over it.
 */
@RunWith(AndroidJUnit4::class)
class UserCaTest {
  private val step = InstrumentationRegistry.getArguments().getString("userCa")
  private val dir = InstrumentationRegistry.getInstrumentation().targetContext.filesDir

  @Test
  fun prepare() {
    assumeTrue(step == "prepare")
    val ca = DeviceCerts.ca("Test user CA")
    File(dir, "user-ca.pem").writeText(DeviceCerts.pem(ca.certificate))
    File(dir, "user-ca.key").writeBytes(ca.keys.private.encoded)
  }

  @Test
  fun aServerCertificateFromAUserAddedCaIsRefused() {
    assumeTrue(step == "installed")
    val certificate = File(dir, "user-ca.pem").inputStream().use {
      CertificateFactory.getInstance("X.509").generateCertificate(it) as X509Certificate
    }
    val key = KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(File(dir, "user-ca.key").readBytes()))
    val ca = DeviceCerts.Issued(KeyPair(certificate.publicKey, key), listOf(certificate))

    val store = KeyStore.getInstance("AndroidCAStore").apply { load(null) }
    val aliases = store.aliases().toList().filter { store.getCertificate(it) == certificate }
    assertTrue("the CA is in the user store: $aliases", aliases.isNotEmpty() && aliases.all { it.startsWith("user:") })

    val context = DeviceCerts.serverContext(DeviceCerts.server(MailServer.IMAP.host, ca))
    LocalServer.imap(context).use { server ->
      val (calls) = localCalls(imap = server, trust = MailSockets().systemTrust())
      val id = runBlocking { calls.open("imap") }
      assertEquals("ERR_MAIL_CERTIFICATE", codeOf { calls.write(id, "a1 CAPABILITY\r\n".latin1(), 15_000.0) })
      settle()
      assertEquals(1, server.accepted.get())
      assertEquals(0, server.handshakes.get())
      assertEquals("", server.received)
    }
    // The control: the same chain passes where the CA is trusted, so the refusal above is the store's.
    LocalServer.imap(context).use { server ->
      val (calls) = localCalls(imap = server, trust = DeviceCerts.trusting(ca))
      runBlocking {
        val id = calls.open("imap")
        assertEquals("* OK local IMAP ready\r\n", calls.read(id, 15_000.0)?.toString(Charsets.ISO_8859_1))
        calls.close(id)
      }
    }
  }
}
