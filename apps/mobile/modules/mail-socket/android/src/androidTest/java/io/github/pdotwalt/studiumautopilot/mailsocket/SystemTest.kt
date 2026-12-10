package io.github.pdotwalt.studiumautopilot.mailsocket

import androidx.test.ext.junit.runners.AndroidJUnit4
import java.security.KeyStore
import java.security.cert.X509Certificate
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The app's module on Android: the system's dialler and trust store only, and only the university's two servers. Every other
 * test on the device gives the module a local dialler.
 */
@RunWith(AndroidJUnit4::class)
class SystemTest {
  @Test
  fun theAppsModuleDialsWithTheSystemDiallerAndTrustsAndroidsSystemStore() {
    val module = MailSockets()
    assertSame(Dialer.SYSTEM, module.dialer)
    val trust = module.systemTrust()
    assertSame(SystemTrust.manager, trust)
    // Android's Network Security Config: the trust the app's config gives every socket of the app, not one of ours.
    assertEquals("android.security.net.config.RootTrustManager", trust.javaClass.name)
  }

  @Test
  fun theSystemTrustAnchorsAreAndroidsSystemCasAndNoUserAddedOne() {
    val store = KeyStore.getInstance("AndroidCAStore").apply { load(null) }
    val system = store.aliases().toList().filter { it.startsWith("system:") }
      .map { (store.getCertificate(it) as X509Certificate).subjectX500Principal }.toSet()
    val anchors = SystemTrust.manager.acceptedIssuers.map { it.subjectX500Principal }
    assertTrue("the system store has CAs", system.size > 50)
    assertTrue("every anchor is a system CA", anchors.isNotEmpty() && anchors.all { it in system })
  }

  @Test
  fun onlyTheTwoUniversityServersCanBeNamed() {
    val calls = MailCalls(MailSockets())
    for (role in listOf("pop3", "IMAP", "mailserv.uni-tuebingen.de", "")) {
      assertEquals(role, "ERR_MAIL_UNKNOWN_SERVER", codeOf { calls.open(role) })
    }
    runBlocking { calls.close(calls.open("imap")) }
  }

  @Test
  fun theSystemDiallerRefusesAnyOtherHostOrPortBeforeItResolvesOrConnects() {
    for ((host, port) in listOf("example.org" to 993, "mailserv.uni-tuebingen.de" to 143, "smtpserv.uni-tuebingen.de" to 465,
      "127.0.0.1" to 993, "mailserv.uni-tuebingen.de" to 587)) {
      val kind = runCatching { Dialer.SYSTEM.dial(host, port, 1_000) }.exceptionOrNull() as? MailException
      assertEquals("$host:$port", MailErrorKind.UNKNOWN_SERVER, kind?.kind)
    }
  }
}
