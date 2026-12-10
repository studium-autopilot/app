package io.github.pdotwalt.studiumautopilot.mailsocket

import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The success path against the university's real servers with the app's module as it is (`MailSockets()`: the system's dialler
 * and trust store): IMAP's TLS handshake and greeting, SMTP's greeting, EHLO, STARTTLS, the handshake and EHLO over TLS, QUIT.
 * Never AUTH, a user name or a password. It logs the greeting's first word and yes/no answers only, never other server text.
 * Only with `-e realHosts 1` (it needs the network), so `connectedAndroidTest` passes over it.
 */
@RunWith(AndroidJUnit4::class)
class RealHostsTest {
  private val calls = MailCalls(MailSockets())

  @Test
  fun imapAndSmtpPassTheSystemsCheckWithoutALogin() = runBlocking {
    assumeTrue(InstrumentationRegistry.getArguments().getString("realHosts") == "1")
    val imap = calls.open("imap")
    val greeting = lines(imap) { it.startsWith("* ") }
    say("IMAP greeting's first word: ${firstWord(greeting)}")
    assertTrue(greeting.first().startsWith("* OK"))
    calls.close(imap)

    val smtp = calls.open("smtp")
    val hello = lines(smtp) { it.startsWith("220 ") }
    say("SMTP greeting's first word: ${firstWord(hello)}")
    calls.write(smtp, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0)
    val plain = lines(smtp) { it.startsWith("250 ") }
    val offersStartTls = plain.any { it.drop(4).uppercase() == "STARTTLS" }
    say("SMTP plain EHLO offers STARTTLS: $offersStartTls, offers AUTH: ${plain.any { it.drop(4).uppercase().startsWith("AUTH") }}")
    assertTrue(offersStartTls)
    calls.write(smtp, "STARTTLS\r\n".latin1(), 15_000.0)
    val ready = lines(smtp) { Regex("^\\d{3} ").containsMatchIn(it) }
    say("SMTP STARTTLS answered 220: ${ready.last().startsWith("220")}")
    assertTrue(ready.last().startsWith("220"))
    calls.startTls(smtp)
    calls.write(smtp, "EHLO [127.0.0.1]\r\n".latin1(), 15_000.0)
    val secure = lines(smtp) { it.startsWith("250 ") }
    say("SMTP EHLO over TLS answered 250: ${secure.last().startsWith("250 ")}, offers AUTH: ${secure.any { it.drop(4).uppercase().startsWith("AUTH") }}")
    calls.write(smtp, "QUIT\r\n".latin1(), 15_000.0)
    calls.close(smtp)
    assertEquals(true, secure.last().startsWith("250 "))
  }

  /** The server's lines up to one that `done` accepts. */
  private suspend fun lines(id: Int, done: (String) -> Boolean): List<String> {
    var buffer = ""
    while (true) {
      val chunk = calls.read(id, 15_000.0) ?: error("the server closed the connection")
      buffer += chunk.toString(Charsets.ISO_8859_1)
      if (!buffer.endsWith("\r\n")) continue
      val lines = buffer.split("\r\n").filter { it.isNotEmpty() }
      if (done(lines.last())) return lines
    }
  }

  private fun firstWord(lines: List<String>) = lines.first().substringBefore(' ')

  private fun say(line: String) {
    Log.i("MailRealHosts", line)
  }
}
