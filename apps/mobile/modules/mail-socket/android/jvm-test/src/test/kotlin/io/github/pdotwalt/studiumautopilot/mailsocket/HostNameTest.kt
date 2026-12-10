package io.github.pdotwalt.studiumautopilot.mailsocket

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class HostNameTest {
  private val host = "mailserv.uni-tuebingen.de"

  @Test
  fun `a name matches the host exactly, without case or a final dot`() {
    for (name in listOf("mailserv.uni-tuebingen.de", "MAILSERV.Uni-Tuebingen.DE", "mailserv.uni-tuebingen.de.")) {
      assertEquals(true, HostName.nameMatches(name, host), name)
    }
    for (name in listOf("smtpserv.uni-tuebingen.de", "uni-tuebingen.de", "mailserv.uni-tuebingen.de.example.org", "xmailserv.uni-tuebingen.de", "")) {
      assertEquals(false, HostName.nameMatches(name, host), name)
    }
  }

  @Test
  fun `a wildcard stands for exactly one whole left-most label, with two labels after it`() {
    assertEquals(true, HostName.nameMatches("*.uni-tuebingen.de", host))
    for (name in listOf("*.de", "*", "*.*.de", "mail*.uni-tuebingen.de", "*serv.uni-tuebingen.de", "*.tuebingen.de", "mailserv.*.de")) {
      assertEquals(false, HostName.nameMatches(name, host), name)
    }
    assertEquals(false, HostName.nameMatches("*.uni-tuebingen.de", "a.mailserv.uni-tuebingen.de"))
    assertEquals(false, HostName.nameMatches("*.uni-tuebingen.de", "uni-tuebingen.de"))
  }
}
