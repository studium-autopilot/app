package io.github.pdotwalt.studiumautopilot.mailsocket

import org.junit.jupiter.api.AfterEach

/**
 * What the tests of the AGENTS.md rule 10 › Mail promises share. They run the Android core against local fake servers with
 * certificates made for the run (`TestCerts`; the test CA stands in for the system's trust store), the Windows app's
 * `connect.test.ts` cases, case for case: one class per concept, each closing the fake servers it started after every test.
 */
abstract class SocketTest {
  private val closing = mutableListOf<AutoCloseable>()

  protected fun <T : AutoCloseable> T.closed(): T = also { closing += it }

  @AfterEach
  fun tearDown() = closing.forEach { runCatching { it.close() } }

  /** The kind of the `MailException` the block throws, or null when it throws none. */
  protected fun kindOf(block: () -> Unit): MailErrorKind? = try {
    block()
    null
  } catch (error: MailException) {
    error.kind
  }

  protected fun MailSockets.text(id: Int, timeoutMs: Double = 15_000.0): String? = read(id, timeoutMs)?.let { String(it, Charsets.ISO_8859_1) }
}

fun waitFor(timeoutMs: Long = 5_000, condition: () -> Boolean) {
  val until = System.currentTimeMillis() + timeoutMs
  while (!condition()) {
    check(System.currentTimeMillis() < until) { "condition not met in $timeoutMs ms" }
    Thread.sleep(20)
  }
}
